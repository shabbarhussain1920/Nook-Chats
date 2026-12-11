import React, { useEffect, useRef, useState } from 'react';
import {
  AtSign,
  Camera,
  Check,
  Clock,
  ImagePlus,
  Mail,
  Pencil,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { BADGE_THEMES } from '../constants/themes';
import { compressImageFile } from '../utils/media';
import { isValidNookId, sanitizeGuestName, sanitizeNookId } from '../utils/names';
import { Avatar } from './Avatar';
import { CameraCaptureModal } from './CameraCaptureModal';

export interface JoinConfirmPayload {
  guestName: string;
  nookId: string;
  photoDataUrl: string;
  statusText: string;
}

interface JoinConfirmModalProps {
  isOpen: boolean;
  mode: 'guest' | 'registered';
  isNewRegisteredProfile?: boolean;
  initialName: string;
  initialEmail?: string;
  initialNookId?: string;
  initialPhotoDataUrl: string;
  googlePhotoUrl?: string;
  initialStatusText?: string;
  themeIndex: number;
  startInEditMode?: boolean;
  submitting: boolean;
  error?: string | null;
  onCheckNookIdAvailable?: (candidateId: string) => Promise<boolean>;
  onCancel: () => void;
  onDoItLater?: () => Promise<void> | void;
  onProceed: (payload: JoinConfirmPayload) => Promise<void> | void;
}

export const JoinConfirmModal: React.FC<JoinConfirmModalProps> = ({
  isOpen,
  mode,
  isNewRegisteredProfile = false,
  initialName,
  initialEmail = '',
  initialNookId = '',
  initialPhotoDataUrl,
  googlePhotoUrl = '',
  initialStatusText = '',
  themeIndex,
  startInEditMode = false,
  submitting,
  error,
  onCheckNookIdAvailable,
  onCancel,
  onDoItLater,
  onProceed,
}) => {
  const [name, setName] = useState(initialName);
  const [nookId, setNookId] = useState(initialNookId);
  const [photoDataUrl, setPhotoDataUrl] = useState(initialPhotoDataUrl);
  const [statusText, setStatusText] = useState(initialStatusText);
  const [isEditing, setIsEditing] = useState(startInEditMode);
  const [focusTarget, setFocusTarget] = useState<'name' | 'nookId' | 'photo'>('name');
  const [nookIdStatus, setNookIdStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [localError, setLocalError] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const nookIdInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName(initialName);
    setNookId(sanitizeNookId(initialNookId));
    setPhotoDataUrl(initialPhotoDataUrl);
    setStatusText(initialStatusText);
    const cleaned = sanitizeGuestName(initialName);
    const cleanedId = sanitizeNookId(initialNookId);
    const needsNookIdEdit = mode === 'registered' && !isValidNookId(cleanedId);
    setIsEditing(startInEditMode || cleaned.length < 2 || needsNookIdEdit);
    setFocusTarget(needsNookIdEdit ? 'nookId' : 'name');
    setNookIdStatus('idle');
    setLocalError(null);
  }, [isOpen, mode, initialName, initialNookId, initialPhotoDataUrl, initialStatusText, startInEditMode]);

  useEffect(() => {
    if (error && isOpen) {
      setIsEditing(true);
    }
  }, [error, isOpen]);

  useEffect(() => {
    if (isOpen && isEditing) {
      window.requestAnimationFrame(() => {
        if (focusTarget === 'nookId' && nookIdInputRef.current) {
          nookIdInputRef.current.focus();
        } else if (focusTarget === 'name') {
          nameInputRef.current?.focus();
        }
      });
    }
  }, [isOpen, isEditing, focusTarget]);

  if (!isOpen) return null;

  const cleanedName = sanitizeGuestName(name);
  const cleanedNookId = sanitizeNookId(nookId);
  const cleanedStatus = statusText.trim().slice(0, 80);
  const isRegistered = mode === 'registered';
  const themeName = BADGE_THEMES[themeIndex]?.name || 'Warm';
  const isUsingGooglePhoto = Boolean(googlePhotoUrl && photoDataUrl === googlePhotoUrl);

  const suggestedIds = (() => {
    if (!isRegistered) return [] as string[];
    const baseName = sanitizeNookId(cleanedName.replace(/\s+/g, '_'));
    const baseEmail = sanitizeNookId((initialEmail || '').split('@')[0] || '');
    const primary = baseName.length >= 3 ? baseName : baseEmail.length >= 3 ? baseEmail : 'nook_user';
    const raw = [
      primary,
      `${primary.slice(0, 14)}_nook`,
      baseEmail && baseEmail !== primary && baseEmail.length >= 3 ? baseEmail : `${primary.slice(0, 15)}_01`,
      `${primary.slice(0, 15)}_24`,
    ]
      .map((s) => sanitizeNookId(s))
      .filter((s) => isValidNookId(s));
    return Array.from(new Set(raw)).slice(0, 4);
  })();

  const handleCheckAvailability = async (candidate?: string) => {
    const target = sanitizeNookId(candidate ?? nookId);
    if (!isValidNookId(target) || !onCheckNookIdAvailable) return;
    setNookIdStatus('checking');
    setLocalError(null);
    try {
      const ok = await onCheckNookIdAvailable(target);
      setNookIdStatus(ok ? 'available' : 'taken');
    } catch {
      setNookIdStatus('idle');
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLocalError(null);
    try {
      const compressed = await compressImageFile(file, 320, 0.78, 180000);
      setPhotoDataUrl(compressed);
    } catch {
      setLocalError('Could not process that image. Please try another photo.');
    }
  };

  const handleConfirmProceed = () => {
    setLocalError(null);
    if (cleanedName.length < 2 || cleanedName.length > 24) {
      setFocusTarget('name');
      setIsEditing(true);
      setLocalError(
        `Please enter a ${isRegistered ? 'display name' : 'guest name'} between 2 and 24 characters.`
      );
      window.requestAnimationFrame(() => nameInputRef.current?.focus());
      return;
    }
    if (isRegistered && !isValidNookId(cleanedNookId)) {
      setFocusTarget('nookId');
      setIsEditing(true);
      setLocalError(
        'Please choose a unique Nook User ID (3–20 characters, lowercase letters, numbers, or underscores).'
      );
      return;
    }
    void onProceed({
      guestName: cleanedName,
      nookId: isRegistered ? cleanedNookId : '',
      photoDataUrl,
      statusText: isRegistered ? cleanedStatus : '',
    });
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
        <div
          className="w-full max-w-md rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="join-confirm-title"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-[var(--nook-border)]">
            <div className="min-w-0">
              <h2 id="join-confirm-title" className="font-display font-bold text-base truncate">
                {isEditing
                  ? isRegistered
                    ? 'Edit Your Google Profile Details'
                    : 'Edit Your Join Details'
                  : isRegistered
                  ? isNewRegisteredProfile
                    ? 'Confirm Your Google Profile'
                    : 'Ready to Join Nook?'
                  : 'Ready to Join Nook?'}
              </h2>
              <p className="text-xs text-[var(--nook-text-muted)] truncate">
                {isRegistered
                  ? isEditing
                    ? 'Customize your name, unique User ID, photo, or one-liner status'
                    : 'Auto-fetched from Google · Confirm or change before entering'
                  : 'Guest session · Confirm your name & profile photo'}
              </p>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={onCancel}
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--nook-surface-muted)] disabled:opacity-50 cursor-pointer shrink-0"
              aria-label="Cancel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <div className="p-5 overflow-y-auto nook-scroll space-y-4">
            {!isEditing ? (
              /* Confirmation Summary View */
              <div className="flex flex-col items-center text-center space-y-3.5 py-1">
                <div className="relative inline-flex items-center justify-center pb-2">
                  <Avatar
                    name={cleanedName || 'Nook'}
                    themeIndex={themeIndex}
                    photoDataUrl={photoDataUrl}
                    size="xl"
                  />
                  {isRegistered ? (
                    <span
                      className="absolute top-0 -right-1 w-6 h-6 rounded-full bg-emerald-600 text-white border-2 border-[var(--nook-surface)] flex items-center justify-center shadow-xs"
                      title="Verified Google account"
                    >
                      <UserCheck className="w-3 h-3" />
                    </span>
                  ) : null}
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setFocusTarget('photo');
                      setIsEditing(true);
                    }}
                    className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xs text-[10px] font-semibold text-[var(--nook-primary)] hover:bg-[var(--nook-surface-muted)] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    aria-label="Edit photo"
                  >
                    <Pencil className="w-2.5 h-2.5 shrink-0" />
                    <span>Edit</span>
                  </button>
                </div>

                <div className="space-y-1 max-w-full">
                  <p className="text-xs text-[var(--nook-text-muted)]">
                    {isRegistered ? 'Joining with Google as' : 'You are joining as guest name'}
                  </p>
                  <div className="inline-flex items-center justify-center gap-2 max-w-full flex-wrap">
                    <p className="font-display font-extrabold text-xl tracking-tight text-[var(--nook-text)] break-words">
                      {cleanedName}
                    </p>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setFocusTarget('name');
                        setIsEditing(true);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-[10px] font-semibold text-[var(--nook-primary)] hover:opacity-85 disabled:opacity-50 cursor-pointer shrink-0"
                      aria-label={isRegistered ? 'Edit display name' : 'Edit guest name'}
                    >
                      <Pencil className="w-2.5 h-2.5 shrink-0" />
                      <span>Edit</span>
                    </button>
                  </div>
                  <p className="text-xs text-[var(--nook-text-muted)]">
                    {isUsingGooglePhoto
                      ? 'Profile photo fetched from Google'
                      : photoDataUrl
                      ? 'Custom profile photo'
                      : `${themeName} initials avatar`}
                  </p>
                </div>

                {isRegistered ? (
                  <div className="w-full rounded-2xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] divide-y divide-[var(--nook-border)] text-left">
                    {/* Unique Nook User ID row with quick Change trigger */}
                    <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <AtSign className="w-4 h-4 text-[var(--nook-primary)] shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-[var(--nook-text-muted)]">
                            Unique Nook User ID
                          </p>
                          <p className="text-xs font-mono-tabular font-semibold text-[var(--nook-text)] truncate">
                            @{cleanedNookId}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => {
                          setFocusTarget('nookId');
                          setIsEditing(true);
                        }}
                        className="text-xs font-semibold text-[var(--nook-primary)] hover:underline shrink-0 cursor-pointer px-1.5 py-1"
                      >
                        Change ID
                      </button>
                    </div>

                    {initialEmail ? (
                      <div className="px-4 py-2.5 flex items-start gap-2.5">
                        <Mail className="w-4 h-4 text-[var(--nook-primary)] shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-semibold text-[var(--nook-text-muted)]">
                            Google Email (private · never shown in chat)
                          </p>
                          <p className="text-xs font-medium text-[var(--nook-text)] truncate">
                            {initialEmail}
                          </p>
                        </div>
                      </div>
                    ) : null}

                    <div className="px-4 py-2.5 flex items-start gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold text-[var(--nook-text-muted)]">
                          Sign-in Security
                        </p>
                        <p className="text-xs text-[var(--nook-text)]">
                          Secured automatically via Google Sign-In (no separate password needed)
                        </p>
                      </div>
                    </div>

                    <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-[11px] font-semibold text-[var(--nook-text-muted)]">
                          One-liner status
                        </p>
                        <p className="text-xs sm:text-sm text-[var(--nook-text)] leading-snug break-words">
                          {cleanedStatus
                            ? `“${cleanedStatus}”`
                            : 'No status yet — tap Edit to add one'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => {
                          setFocusTarget('photo');
                          setIsEditing(true);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--nook-surface)] border border-[var(--nook-border)] text-[10px] font-semibold text-[var(--nook-primary)] hover:opacity-85 disabled:opacity-50 cursor-pointer shrink-0"
                        aria-label="Edit status"
                      >
                        <Pencil className="w-2.5 h-2.5 shrink-0" />
                        <span>Edit</span>
                      </button>
                    </div>
                  </div>
                ) : null}

                {!isRegistered ? (
                  <div className="w-full rounded-2xl px-3.5 py-2.5 bg-amber-500/10 border border-amber-500/25 text-left flex items-start gap-2.5">
                    <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-[var(--nook-text)] leading-relaxed">
                      Joining as a Guest will reset your Guest Name and auto-delete all data from that session immediately upon logout or after 24 hours.
                    </p>
                  </div>
                ) : null}

                <p className="text-xs text-[var(--nook-text-muted)] leading-relaxed">
                  {isRegistered
                    ? 'Confirm these details to enter Nook, or tap Edit beside any item to update it.'
                    : 'Remember this Guest Name so your friends can recognize you in chat.'}
                </p>
              </div>
            ) : (
              /* Inline Edit View inside Popup */
              <div className="space-y-4">
                {/* Photo Editor */}
                <div className="flex items-center gap-3.5 p-3 rounded-2xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)]">
                  <Avatar
                    name={cleanedName || (isRegistered ? 'User' : 'Guest')}
                    themeIndex={themeIndex}
                    photoDataUrl={photoDataUrl}
                    size="lg"
                  />
                  <div className="flex-1 min-w-0 space-y-2">
                    <p className="text-xs font-semibold text-[var(--nook-text)]">
                      Profile Photo
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => setCameraOpen(true)}
                        className="px-2.5 py-1.5 rounded-xl bg-[var(--nook-surface)] border border-[var(--nook-border)] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-85 cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5 text-[var(--nook-primary)]" />
                        Camera
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => fileInputRef.current?.click()}
                        className="px-2.5 py-1.5 rounded-xl bg-[var(--nook-surface)] border border-[var(--nook-border)] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-85 cursor-pointer"
                      >
                        <ImagePlus className="w-3.5 h-3.5 text-[var(--nook-primary)]" />
                        Upload
                      </button>
                      {isRegistered && googlePhotoUrl && photoDataUrl !== googlePhotoUrl ? (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setPhotoDataUrl(googlePhotoUrl)}
                          className="px-2.5 py-1.5 rounded-xl bg-[var(--nook-surface)] border border-[var(--nook-border)] text-xs font-semibold inline-flex items-center gap-1 hover:opacity-85 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-[var(--nook-primary)]" />
                          Google Photo
                        </button>
                      ) : null}
                      {photoDataUrl ? (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setPhotoDataUrl('')}
                          className="px-2.5 py-1.5 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-semibold inline-flex items-center gap-1 hover:bg-red-500/20 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handlePhotoUpload(e)}
                  />
                </div>

                {/* Auto-fetched Google Email & Security Read-Only Row */}
                {isRegistered && initialEmail ? (
                  <div className="px-3.5 py-2.5 rounded-2xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="text-[11px] text-[var(--nook-text-muted)]">
                        Google Account (auto-verified · private)
                      </p>
                      <p className="font-medium text-[var(--nook-text)] truncate">{initialEmail}</p>
                    </div>
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  </div>
                ) : null}

                {/* Name Input */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="confirm-name-input" className="font-semibold text-[var(--nook-text)]">
                      {isRegistered ? 'Display Name' : 'Guest Name'}
                    </label>
                    <span className="font-mono-tabular text-[var(--nook-text-muted)]">
                      {cleanedName.length}/24
                    </span>
                  </div>
                  <input
                    ref={nameInputRef}
                    id="confirm-name-input"
                    type="text"
                    maxLength={24}
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder={
                      isRegistered
                        ? 'Choose your Display Name (2–24 chars)'
                        : 'Choose your Guest Name (2–24 chars)'
                    }
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)]"
                  />
                </div>

                {/* Unique Nook User ID Selector & Editor (Registered Users Only) */}
                {isRegistered ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="confirm-nook-id-input" className="font-semibold text-[var(--nook-text)]">
                        Choose Your Unique Nook User ID
                      </label>
                      <span className="font-mono-tabular text-[var(--nook-text-muted)]">
                        {cleanedNookId.length}/20
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1 min-w-0">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-[var(--nook-primary)] pointer-events-none">
                          @
                        </span>
                        <input
                          ref={nookIdInputRef}
                          id="confirm-nook-id-input"
                          type="text"
                          maxLength={20}
                          value={nookId}
                          onChange={(e) => {
                            setNookId(sanitizeNookId(e.target.value));
                            setNookIdStatus('idle');
                            if (localError) setLocalError(null);
                          }}
                          placeholder="your_unique_id"
                          className="w-full h-11 pl-8 pr-3.5 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-sm font-mono-tabular font-medium focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)]"
                        />
                      </div>
                      {onCheckNookIdAvailable ? (
                        <button
                          type="button"
                          disabled={submitting || !isValidNookId(cleanedNookId) || nookIdStatus === 'checking'}
                          onClick={() => void handleCheckAvailability()}
                          className="h-11 px-3 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold hover:opacity-85 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {nookIdStatus === 'checking' ? 'Checking…' : 'Check'}
                        </button>
                      ) : null}
                    </div>

                    {nookIdStatus === 'available' ? (
                      <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        @{cleanedNookId} is available for your Nook account.
                      </p>
                    ) : nookIdStatus === 'taken' ? (
                      <p className="text-xs font-medium text-red-600 dark:text-red-400">
                        @{cleanedNookId} is already taken. Try another ID or pick a suggestion below.
                      </p>
                    ) : (
                      <p className="text-[11px] text-[var(--nook-text-muted)]">
                        3–20 lowercase letters, numbers, or underscores. Must be unique on Nook.
                      </p>
                    )}

                    {suggestedIds.length > 0 ? (
                      <div className="space-y-1">
                        <p className="text-[11px] font-medium text-[var(--nook-text-muted)]">
                          Quick pick a User ID:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {suggestedIds.map((sug) => {
                            const selected = cleanedNookId === sug;
                            return (
                              <button
                                key={sug}
                                type="button"
                                disabled={submitting}
                                onClick={() => {
                                  setNookId(sug);
                                  setNookIdStatus('idle');
                                  setLocalError(null);
                                }}
                                className={`px-2.5 py-1 rounded-lg text-xs font-mono-tabular border transition-colors cursor-pointer ${
                                  selected
                                    ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] border-[var(--nook-primary)] font-semibold'
                                    : 'bg-[var(--nook-surface-muted)] text-[var(--nook-text)] border-[var(--nook-border)] hover:opacity-85'
                                }`}
                              >
                                @{sug}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* One-Liner Status (Registered Users) */}
                {isRegistered ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="confirm-status-input" className="font-semibold text-[var(--nook-text)]">
                        One-liner status
                      </label>
                      <span className="font-mono-tabular text-[var(--nook-text-muted)]">
                        {statusText.trim().length}/80
                      </span>
                    </div>
                    <input
                      id="confirm-status-input"
                      type="text"
                      maxLength={80}
                      value={statusText}
                      onChange={(e) => setStatusText(e.target.value)}
                      placeholder="Write a short one-liner status (optional)"
                      className="w-full h-11 px-3.5 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)]"
                    />
                  </div>
                ) : null}
                {!isRegistered ? (
                  <div className="rounded-2xl px-3.5 py-2.5 bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5">
                    <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-[var(--nook-text)] leading-relaxed">
                      Joining as a Guest will reset your Guest Name and auto-delete all data from that session immediately upon logout or after 24 hours.
                    </p>
                  </div>
                ) : null}
              </div>
            )}

            {(localError || error) ? (
              <div className="rounded-xl px-3.5 py-2.5 bg-red-500/10 border border-red-500/25 text-xs text-red-700 dark:text-red-300 leading-relaxed">
                {localError || error}
              </div>
            ) : null}
          </div>

          {/* Footer Buttons */}
          <div className="px-5 py-4 border-t border-[var(--nook-border)] flex flex-col items-center gap-2">
            {!isEditing ? (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmProceed}
                  className="min-w-[210px] px-6 h-11 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shadow-xs"
                >
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{submitting ? 'Joining…' : 'Confirm & Proceed'}</span>
                </button>
                {isRegistered && onDoItLater ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void onDoItLater()}
                    className="px-4 py-1.5 rounded-xl text-xs font-semibold text-[var(--nook-text-muted)] hover:text-[var(--nook-text)] hover:bg-[var(--nook-surface-muted)] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    I&apos;ll do it later
                  </button>
                ) : null}
              </>
            ) : (
              <>
                <div className="w-full flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      if (cleanedName.length >= 2) {
                        setIsEditing(false);
                        setLocalError(null);
                      } else {
                        onCancel();
                      }
                    }}
                    className="h-11 px-4 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-sm font-semibold hover:opacity-85 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    {cleanedName.length >= 2 ? 'Preview' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleConfirmProceed}
                    className="flex-1 h-11 px-4 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <Check className="w-4 h-4 shrink-0" />
                    <span>{submitting ? 'Joining…' : 'Confirm & Proceed'}</span>
                  </button>
                </div>
                {isRegistered && onDoItLater ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void onDoItLater()}
                    className="px-4 py-1 rounded-xl text-xs font-semibold text-[var(--nook-text-muted)] hover:text-[var(--nook-text)] hover:bg-[var(--nook-surface-muted)] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    I&apos;ll do it later
                  </button>
                ) : null}
              </>
            )}
          </div>
        </div>
      </div>

      <CameraCaptureModal
        isOpen={cameraOpen}
        mode="photo"
        title="Profile Photo Snap"
        onClose={() => setCameraOpen(false)}
        onCapturePhoto={(url) => setPhotoDataUrl(url)}
      />
    </>
  );
};
