import React, { useEffect, useRef, useState } from 'react';
import {
  AtSign,
  Camera,
  Check,
  ImagePlus,
  Pencil,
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
  initialNookId?: string;
  initialPhotoDataUrl: string;
  initialStatusText?: string;
  themeIndex: number;
  startInEditMode?: boolean;
  submitting: boolean;
  error?: string | null;
  onCancel: () => void;
  onProceed: (payload: JoinConfirmPayload) => Promise<void> | void;
}

export const JoinConfirmModal: React.FC<JoinConfirmModalProps> = ({
  isOpen,
  mode,
  isNewRegisteredProfile = false,
  initialName,
  initialNookId = '',
  initialPhotoDataUrl,
  initialStatusText = '',
  themeIndex,
  startInEditMode = false,
  submitting,
  error,
  onCancel,
  onProceed,
}) => {
  const [name, setName] = useState(initialName);
  const [nookId, setNookId] = useState(initialNookId);
  const [photoDataUrl, setPhotoDataUrl] = useState(initialPhotoDataUrl);
  const [statusText, setStatusText] = useState(initialStatusText);
  const [isEditing, setIsEditing] = useState(startInEditMode);
  const [localError, setLocalError] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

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
    setLocalError(null);
  }, [isOpen, mode, initialName, initialNookId, initialPhotoDataUrl, initialStatusText, startInEditMode]);

  useEffect(() => {
    if (error && isOpen) {
      setIsEditing(true);
    }
  }, [error, isOpen]);

  useEffect(() => {
    if (isOpen && isEditing) {
      window.requestAnimationFrame(() => nameInputRef.current?.focus());
    }
  }, [isOpen, isEditing]);

  if (!isOpen) return null;

  const cleanedName = sanitizeGuestName(name);
  const cleanedNookId = sanitizeNookId(nookId);
  const cleanedStatus = statusText.trim().slice(0, 80);
  const isRegistered = mode === 'registered';
  const themeName = BADGE_THEMES[themeIndex]?.name || 'Warm';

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
      setIsEditing(true);
      setLocalError(
        `Please enter a ${isRegistered ? 'user name' : 'guest name'} between 2 and 24 characters.`
      );
      window.requestAnimationFrame(() => nameInputRef.current?.focus());
      return;
    }
    if (isRegistered && !isValidNookId(cleanedNookId)) {
      setIsEditing(true);
      setLocalError(
        'Please choose a unique Nook ID (3–20 characters, lowercase letters, numbers, or underscores).'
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
                  ? isNewRegisteredProfile
                    ? 'Set Up Your Profile'
                    : 'Edit Your Join Details'
                  : 'Ready to Join Nook?'}
              </h2>
              <p className="text-xs text-[var(--nook-text-muted)] truncate">
                {isRegistered
                  ? 'Registered account · Name, photo & one-liner status'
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
                <div className="relative">
                  <Avatar
                    name={cleanedName || 'Nook'}
                    themeIndex={themeIndex}
                    photoDataUrl={photoDataUrl}
                    size="xl"
                  />
                  {isRegistered ? (
                    <span
                      className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-emerald-600 text-white border-2 border-[var(--nook-surface)] flex items-center justify-center shadow-xs"
                      title="Registered account"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                    </span>
                  ) : null}
                </div>

                <div className="space-y-1.5 max-w-full">
                  <p className="text-xs text-[var(--nook-text-muted)]">
                    {isRegistered ? 'You are joining as registered user' : 'You are joining as guest name'}
                  </p>
                  <p className="font-display font-extrabold text-xl tracking-tight text-[var(--nook-text)] break-words">
                    {cleanedName}
                  </p>
                  {isRegistered && cleanedNookId ? (
                    <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--nook-primary-soft)] border border-[var(--nook-primary)]/30 text-xs font-semibold text-[var(--nook-primary)]">
                      <AtSign className="w-3 h-3" />
                      <span className="font-mono-tabular">{cleanedNookId}</span>
                      <span className="text-[10px] opacity-75 font-sans">· Unique Nook ID</span>
                    </div>
                  ) : null}
                  <p className="text-xs text-[var(--nook-text-muted)]">
                    {photoDataUrl ? 'Custom profile photo' : `${themeName} initials avatar`}
                  </p>
                </div>

                {isRegistered ? (
                  <div className="w-full rounded-2xl px-4 py-3 bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-left space-y-0.5">
                    <p className="text-[11px] font-semibold text-[var(--nook-text-muted)]">
                      One-liner status
                    </p>
                    <p className="text-sm text-[var(--nook-text)] leading-snug break-words">
                      {cleanedStatus ? `“${cleanedStatus}”` : 'No status set yet'}
                    </p>
                  </div>
                ) : null}

                <p className="text-xs text-[var(--nook-text-muted)] leading-relaxed">
                  {isRegistered
                    ? 'Make sure this is the name, photo, and status you want others to see.'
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
                    <p className="text-xs font-semibold text-[var(--nook-text)]">Profile Photo</p>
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

                {/* Name Input */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="confirm-name-input" className="font-semibold text-[var(--nook-text)]">
                      {isRegistered ? 'User Name' : 'Guest Name'}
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
                        ? 'Choose your User Name (2–24 chars)'
                        : 'Choose your Guest Name (2–24 chars)'
                    }
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)]"
                  />
                </div>

                {/* Unique Nook ID (Registered Users Only) */}
                {isRegistered ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="confirm-nook-id-input" className="font-semibold text-[var(--nook-text)]">
                        Choose your unique Nook ID
                      </label>
                      <span className="font-mono-tabular text-[var(--nook-text-muted)]">
                        {cleanedNookId.length}/20
                      </span>
                    </div>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-[var(--nook-primary)] pointer-events-none">
                        @
                      </span>
                      <input
                        id="confirm-nook-id-input"
                        type="text"
                        maxLength={20}
                        value={nookId}
                        onChange={(e) => {
                          setNookId(sanitizeNookId(e.target.value));
                          if (localError) setLocalError(null);
                        }}
                        placeholder="your_nook_id"
                        className="w-full h-11 pl-8 pr-3.5 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-sm font-mono-tabular font-medium focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)]"
                      />
                    </div>
                    <p className="text-[11px] text-[var(--nook-text-muted)]">
                      3–20 lowercase letters, numbers, or underscores. Shown when others open your profile.
                    </p>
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
              </div>
            )}

            {(localError || error) ? (
              <div className="rounded-xl px-3.5 py-2.5 bg-red-500/10 border border-red-500/25 text-xs text-red-700 dark:text-red-300 leading-relaxed">
                {localError || error}
              </div>
            ) : null}
          </div>

          {/* Footer Buttons */}
          <div className="px-5 py-4 border-t border-[var(--nook-border)] flex items-center gap-2.5">
            {!isEditing ? (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setIsEditing(true)}
                  className="flex-1 h-11 px-4 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-85 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Pencil className="w-4 h-4" />
                  <span>{isRegistered ? 'Edit Profile' : 'Edit Name / Pic'}</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmProceed}
                  className="flex-1 h-11 px-4 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Check className="w-4 h-4" />
                  <span>{submitting ? 'Joining…' : 'Proceed'}</span>
                </button>
              </>
            ) : (
              <>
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
                  <Check className="w-4 h-4" />
                  <span>{submitting ? 'Joining…' : 'Save & Proceed'}</span>
                </button>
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
