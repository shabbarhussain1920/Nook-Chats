import React, { useEffect, useRef, useState } from 'react';
import {
  AtSign,
  Ban,
  Camera,
  Check,
  Eye,
  ImagePlus,
  LogOut,
  MessageSquarePlus,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { BADGE_THEMES } from '../constants/themes';
import { BlockedUser, FriendRequest, PublicProfile } from '../types/nook';
import { compressImageFile } from '../utils/media';
import { isValidNookId, sanitizeGuestName, sanitizeNookId } from '../utils/names';
import { Avatar } from './Avatar';
import { CameraCaptureModal } from './CameraCaptureModal';
import { FriendSummary } from './DirectChatViews';
import { ProfilePhotoViewerModal } from './MessageModals';

interface ProfileModalProps {
  isOpen: boolean;
  initialTab?: 'profile' | 'friends' | 'blocked';
  profile: PublicProfile;
  accountEmail: string;
  googleEmail?: string | null;
  blockedUsers: BlockedUser[];
  friendRequests: FriendRequest[];
  friends: FriendSummary[];
  registeredDirectory: PublicProfile[];
  onClose: () => void;
  onPreviewTheme: (themeIndex: number) => void;
  onSaveProfile: (updates: {
    guestName: string;
    nookId: string;
    themeIndex: number;
    photoDataUrl: string;
    email: string;
    statusText: string;
  }) => Promise<void>;
  onUpgradeWithGoogle: () => Promise<void>;
  onAcceptFriend: (req: FriendRequest) => Promise<void>;
  onDeclineOrRemoveFriend: (req: FriendRequest) => Promise<void>;
  onRemoveFriend: (friend: FriendSummary) => Promise<void>;
  onSendFriendRequest: (target: PublicProfile) => Promise<void>;
  onOpenDirectChatFromFriend: (target: {
    uid: string;
    guestName: string;
    themeIndex: number;
    photoDataUrl?: string;
  }) => Promise<void>;
  onSelectPerson: (person: {
    uid: string;
    guestName: string;
    themeIndex: number;
    photoDataUrl?: string;
    isRegistered: boolean;
  }) => void;
  onBlockUser: (person: { uid: string; guestName: string }) => void;
  onUnblockUser: (blockedUid: string) => Promise<void>;
  onOpenLegal: () => void;
  onDeleteAccount: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isOpen,
  initialTab = 'profile',
  profile,
  accountEmail,
  googleEmail,
  blockedUsers,
  friendRequests,
  friends,
  registeredDirectory,
  onClose,
  onPreviewTheme,
  onSaveProfile,
  onUpgradeWithGoogle,
  onAcceptFriend,
  onDeclineOrRemoveFriend,
  onRemoveFriend,
  onSendFriendRequest,
  onOpenDirectChatFromFriend,
  onSelectPerson,
  onBlockUser,
  onUnblockUser,
  onOpenLegal,
  onDeleteAccount,
  onSignOut,
}) => {
  const [tab, setTab] = useState<'profile' | 'friends' | 'blocked'>(initialTab);
  const [guestName, setGuestName] = useState(profile.guestName);
  const [nookId, setNookId] = useState(profile.nookId || '');
  const [statusText, setStatusText] = useState(profile.statusText || '');
  const [email, setEmail] = useState(accountEmail || googleEmail || '');
  const [themeIndex, setThemeIndex] = useState(profile.themeIndex);
  const [photoDataUrl, setPhotoDataUrl] = useState(profile.photoDataUrl || '');
  const [saving, setSaving] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [photoMenuOpen, setPhotoMenuOpen] = useState(false);
  const [photoViewerOpen, setPhotoViewerOpen] = useState(false);
  const [friendSearch, setFriendSearch] = useState('');
  const [busyFriendId, setBusyFriendId] = useState<string | null>(null);
  const [friendError, setFriendError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setGuestName(profile.guestName);
      setNookId(profile.nookId || '');
      setStatusText(profile.statusText || '');
      setEmail(accountEmail || googleEmail || '');
      setThemeIndex(profile.themeIndex);
      setPhotoDataUrl(profile.photoDataUrl || '');
      setError(null);
      setConfirmDeleteOpen(false);
    }
  }, [isOpen, initialTab, profile, accountEmail, googleEmail]);

  if (!isOpen) return null;

  const handleCloseRevert = () => {
    // Revert live theme preview if cancelled
    onPreviewTheme(profile.themeIndex);
    onClose();
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 320, 0.78, 180000);
      setPhotoDataUrl(compressed);
    } catch {
      setError('Could not process photo.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeGuestName(guestName);
    if (cleaned.length < 2 || cleaned.length > 24) {
      setError('User Name must be 2–24 characters.');
      return;
    }
    const cleanedNookId = profile.isRegistered ? sanitizeNookId(nookId) : '';
    if (profile.isRegistered && cleanedNookId.length > 0 && !isValidNookId(cleanedNookId)) {
      setError('Nook ID must be 3–20 lowercase letters, numbers, or underscores.');
      return;
    }
    const cleanedEmail = profile.isRegistered ? email.trim().slice(0, 120) : '';
    if (cleanedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    const cleanedStatus = profile.isRegistered
      ? statusText.replace(/[\r\n]+/g, ' ').trim().slice(0, 80)
      : '';
    setSaving(true);
    setError(null);
    try {
      await onSaveProfile({
        guestName: cleaned,
        nookId: cleanedNookId,
        themeIndex,
        photoDataUrl,
        email: cleanedEmail,
        statusText: cleanedStatus,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const directoryByUid = new Map(registeredDirectory.map((u) => [u.uid, u]));
  const incomingFriends = friendRequests.filter(
    (r) => r.status === 'pending' && r.toUid === profile.uid
  );
  const sentFriends = friendRequests.filter(
    (r) => r.status === 'pending' && r.fromUid === profile.uid
  );

  const existingFriendPartnerUids = new Set([
    ...friends.map((f) => f.uid),
    ...friendRequests
      .filter((r) => r.status === 'pending' || r.status === 'accepted')
      .flatMap((r) => r.participants)
      .filter((id) => id !== profile.uid),
  ]);
  const blockedSet = new Set(blockedUsers.map((b) => b.blockedUid));

  const discoverableMembers = registeredDirectory.filter(
    (u) => {
      const q = friendSearch.trim().toLowerCase().replace(/^@+/, '');
      return (
        u.isRegistered &&
        u.uid !== profile.uid &&
        !existingFriendPartnerUids.has(u.uid) &&
        !blockedSet.has(u.uid) &&
        (!q ||
          u.guestName.toLowerCase().includes(q) ||
          (u.nookId && u.nookId.toLowerCase().includes(q)))
      );
    }
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
      <div className="w-full max-w-lg max-h-[90dvh] flex flex-col rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--nook-border)]">
          <h2 className="font-display font-bold text-lg">Your Profile</h2>
          <button
            type="button"
            onClick={handleCloseRevert}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--nook-surface-muted)] cursor-pointer"
            aria-label="Close profile"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-2 border-b border-[var(--nook-border)] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
              tab === 'profile'
                ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)]'
                : 'bg-[var(--nook-surface-muted)] text-[var(--nook-text-muted)]'
            }`}
          >
            Profile
          </button>
          <button
            type="button"
            onClick={() => setTab('friends')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
              tab === 'friends'
                ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)]'
                : 'bg-[var(--nook-surface-muted)] text-[var(--nook-text-muted)]'
            }`}
          >
            <span>Friends ({friends.length})</span>
            {incomingFriends.length > 0 ? (
              <span className="px-1.5 py-0.5 rounded-full bg-black/20 text-[10px] font-mono-tabular">
                +{incomingFriends.length}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            onClick={() => setTab('blocked')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
              tab === 'blocked'
                ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)]'
                : 'bg-[var(--nook-surface-muted)] text-[var(--nook-text-muted)]'
            }`}
          >
            <span>Blocked ({blockedUsers.length})</span>
          </button>
        </div>

        <div className="p-5 overflow-y-auto nook-scroll flex-1 space-y-4">
          {tab === 'profile' && (
            <>
              <form onSubmit={(e) => void handleSave(e)} className="space-y-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() => setPhotoMenuOpen((prev) => !prev)}
                        className="relative group rounded-full cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)]"
                        title="Tap to take or upload profile photo"
                        aria-label="Take or upload profile photo"
                        aria-expanded={photoMenuOpen}
                      >
                        <Avatar
                          name={guestName || profile.guestName}
                          themeIndex={themeIndex}
                          photoDataUrl={photoDataUrl}
                          size="lg"
                        />
                        <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] border-2 border-[var(--nook-surface)] flex items-center justify-center shadow-xs group-hover:scale-110 transition-transform">
                          <Camera className="w-3 h-3" />
                        </span>
                      </button>

                      {photoMenuOpen ? (
                        <>
                          <div
                            className="fixed inset-0 z-30"
                            onClick={() => setPhotoMenuOpen(false)}
                          />
                          <div className="absolute left-0 top-full mt-1.5 z-40 w-48 rounded-2xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xl p-1.5 space-y-1">
                            <button
                              type="button"
                              onClick={() => {
                                setPhotoMenuOpen(false);
                                setCameraOpen(true);
                              }}
                              className="w-full px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2 hover:bg-[var(--nook-surface-muted)] cursor-pointer"
                            >
                              <Camera className="w-3.5 h-3.5 text-[var(--nook-primary)]" />
                              Take Photo (Camera)
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPhotoMenuOpen(false);
                                fileRef.current?.click();
                              }}
                              className="w-full px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2 hover:bg-[var(--nook-surface-muted)] cursor-pointer"
                            >
                              <ImagePlus className="w-3.5 h-3.5 text-[var(--nook-primary)]" />
                              Upload Photo
                            </button>
                            {photoDataUrl ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPhotoMenuOpen(false);
                                    setPhotoViewerOpen(true);
                                  }}
                                  className="w-full px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2 hover:bg-[var(--nook-surface-muted)] cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5 text-[var(--nook-primary)]" />
                                  View Photo
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPhotoMenuOpen(false);
                                    setPhotoDataUrl('');
                                  }}
                                  className="w-full px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2 hover:bg-red-500/10 text-red-600 dark:text-red-400 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Remove Photo
                                </button>
                              </>
                            ) : null}
                          </div>
                        </>
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-display font-bold text-base truncate">
                          {guestName || profile.guestName}
                        </p>
                        {profile.isRegistered && (nookId || profile.nookId) ? (
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[var(--nook-primary-soft)] border border-[var(--nook-primary)]/30 text-[11px] font-semibold font-mono-tabular text-[var(--nook-primary)]">
                            <AtSign className="w-2.5 h-2.5" />
                            {nookId || profile.nookId}
                          </span>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-2 flex-wrap text-xs text-[var(--nook-text-muted)]">
                        <span className="truncate">
                          {profile.isRegistered
                            ? 'Registered Account (Verified once)'
                            : 'Guest Account'}
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 font-medium text-[var(--nook-text)]">
                          <Users className="w-3 h-3 text-[var(--nook-primary)]" />
                          {friends.length} {friends.length === 1 ? 'Friend' : 'Friends'}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setPhotoMenuOpen((prev) => !prev)}
                          className="text-xs font-semibold text-[var(--nook-primary)] hover:underline cursor-pointer"
                        >
                          {photoDataUrl ? 'Change profile photo' : 'Add profile photo'}
                        </button>
                        {photoDataUrl !== (profile.photoDataUrl || '') ? (
                          <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                            · Save changes to apply
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleFile(e)}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="profile-guest-name" className="text-xs font-semibold">
                    {profile.isRegistered ? 'User Name' : 'Guest Name'}
                  </label>
                  <input
                    id="profile-guest-name"
                    type="text"
                    maxLength={24}
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    className="w-full h-10 px-3.5 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)]"
                  />
                </div>

                {profile.isRegistered ? (
                  <>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <label htmlFor="profile-nook-id" className="font-semibold">
                          Unique Nook ID
                        </label>
                        <span className="text-[11px] text-[var(--nook-text-muted)]">
                          Visible when someone opens your profile
                        </span>
                      </div>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-[var(--nook-primary)] pointer-events-none">
                          @
                        </span>
                        <input
                          id="profile-nook-id"
                          type="text"
                          maxLength={20}
                          value={nookId}
                          onChange={(e) => setNookId(sanitizeNookId(e.target.value))}
                          placeholder="choose_your_nook_id"
                          className="w-full h-10 pl-8 pr-3.5 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)]"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <label htmlFor="profile-status" className="font-semibold">
                          One-liner status
                        </label>
                        <span className="text-[11px] text-[var(--nook-text-muted)] font-mono-tabular">
                          {statusText.length}/80
                        </span>
                      </div>
                      <input
                        id="profile-status"
                        type="text"
                        maxLength={80}
                        value={statusText}
                        onChange={(e) => setStatusText(e.target.value.replace(/[\r\n]+/g, ' '))}
                        placeholder="Add a one-liner status shown on your profile…"
                        className="w-full h-10 px-3.5 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <label htmlFor="profile-email" className="font-semibold">
                          Email address
                        </label>
                        <span className="text-[11px] text-[var(--nook-text-muted)]">
                          Private · Hidden from everyone
                        </span>
                      </div>
                      <input
                        id="profile-email"
                        type="email"
                        maxLength={120}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Add or update your email address"
                        className="w-full h-10 px-3.5 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)]"
                      />
                      {googleEmail && email.trim().toLowerCase() !== googleEmail.toLowerCase() ? (
                        <p className="text-[11px] text-[var(--nook-text-muted)]">
                          Google sign-in email (only visible to you): {googleEmail}
                        </p>
                      ) : null}
                    </div>
                  </>
                ) : null}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">Change theme</span>
                    <span className="text-[var(--nook-text-muted)]">Live previews app theme</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    {BADGE_THEMES.map((theme) => {
                      const active = themeIndex === theme.index;
                      return (
                        <button
                          key={theme.index}
                          type="button"
                          onClick={() => {
                            setThemeIndex(theme.index);
                            onPreviewTheme(theme.index);
                          }}
                          className={`flex-1 h-11 rounded-xl flex items-center justify-center border cursor-pointer transition-colors ${
                            active
                              ? 'border-[var(--nook-text)] bg-[var(--nook-surface-muted)]'
                              : 'border-transparent hover:bg-[var(--nook-surface-muted)]/60'
                          }`}
                          title={theme.name}
                          aria-label={`Select ${theme.name} theme`}
                        >
                          <span
                            className={`w-6 h-6 rounded-full border-2 ${
                              active ? 'border-white ring-2 ring-[var(--nook-text)]' : 'border-white/70'
                            }`}
                            style={{ backgroundColor: theme.swatch }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {error ? (
                  <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
                ) : null}

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleCloseRevert}
                    className="h-10 px-4 rounded-xl border border-[var(--nook-border)] text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="h-10 px-5 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? 'Saving…' : 'Save Changes'}
                  </button>
                </div>
              </form>

              {!profile.isRegistered ? (
                <div className="rounded-2xl p-3.5 bg-[var(--nook-primary-soft)] border border-[var(--nook-primary)]/30 space-y-2.5">
                  <div className="flex items-center justify-between gap-2.5 flex-wrap">
                    <div className="min-w-0">
                      <p className="font-display font-bold text-sm leading-tight">
                        Member Benefits
                      </p>
                      <p className="text-[11px] text-[var(--nook-text-muted)]">
                        Register once to unlock everything
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={upgrading}
                      onClick={async () => {
                        setUpgrading(true);
                        setError(null);
                        try {
                          await onUpgradeWithGoogle();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Google registration failed.');
                        } finally {
                          setUpgrading(false);
                        }
                      }}
                      className="h-10 px-3.5 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-semibold hover:opacity-95 cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      {upgrading ? 'Registering…' : 'Register with Google'}
                    </button>
                  </div>
                  <ul className="space-y-1 text-xs text-[var(--nook-text)]">
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-[var(--nook-primary)] shrink-0" />
                      <span>Claim your own unique Nook ID (@handle)</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-[var(--nook-primary)] shrink-0" />
                      <span>Add Friends &amp; start private 1-to-1 chats and calls</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-[var(--nook-primary)] shrink-0" />
                      <span>Set a custom one-liner status on your profile</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-[var(--nook-primary)] shrink-0" />
                      <span>Save your user name, photo &amp; theme across devices</span>
                    </li>
                  </ul>
                </div>
              ) : (
                <div className="rounded-2xl p-3.5 bg-emerald-500/10 border border-emerald-500/25 flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <p className="text-xs text-[var(--nook-text)]">
                    <span className="font-semibold">Registered account</span> — one-time registration complete. You can update your email, Guest Name, one-liner status, and profile photo above anytime.
                  </p>
                </div>
              )}

              {/* Safety, Legal & Data */}
              <div className="pt-3 border-t border-[var(--nook-border)] space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--nook-text-muted)]">
                  Safety, Legal &amp; Data
                </p>

                <button
                  type="button"
                  onClick={onOpenLegal}
                  className="w-full h-10 px-4 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold flex items-center justify-between hover:opacity-90 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[var(--nook-primary)]" />
                    Terms, Privacy &amp; Safety Policy
                  </span>
                  <span className="text-[var(--nook-text-muted)]">Open</span>
                </button>

                {!confirmDeleteOpen ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="w-full h-10 px-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-700 dark:text-red-300 text-xs font-semibold flex items-center justify-between hover:bg-red-500/15 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Trash2 className="w-4 h-4" />
                      Delete account &amp; personal data
                    </span>
                  </button>
                ) : (
                  <div className="rounded-2xl p-4 bg-red-500/10 border border-red-500/30 space-y-3">
                    <p className="text-xs font-semibold text-red-700 dark:text-red-200">
                      Permanently delete your profile, custom stickers, block list, registered directory entry, and authentication account? This cannot be undone.
                    </p>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteOpen(false)}
                        className="px-3 py-1.5 rounded-xl border border-[var(--nook-border)] bg-[var(--nook-surface)] text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteAccount()}
                        className="px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
                      >
                        Yes, Delete Permanently
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="w-full h-10 px-4 rounded-xl border border-[var(--nook-border)] text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[var(--nook-surface-muted)] cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  {profile.isRegistered ? 'Sign Out' : 'Sign Out & Delete Guest Session'}
                </button>
              </div>
            </>
          )}

          {tab === 'friends' && !profile.isRegistered && (
            <div className="rounded-2xl p-6 bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[var(--nook-primary-soft)] text-[var(--nook-primary)] flex items-center justify-center mx-auto">
                <Users className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display font-bold text-base">Register to Add Friends</h3>
                <p className="text-xs text-[var(--nook-text-muted)] leading-relaxed">
                  Friend requests and your persistent Friends list require a registered Google account. Upgrade once to keep your friends, profile, and status across devices.
                </p>
              </div>
              <button
                type="button"
                disabled={upgrading}
                onClick={async () => {
                  setUpgrading(true);
                  setFriendError(null);
                  try {
                    await onUpgradeWithGoogle();
                  } catch (err) {
                    setFriendError(
                      err instanceof Error ? err.message : 'Google registration failed.'
                    );
                  } finally {
                    setUpgrading(false);
                  }
                }}
                className="inline-flex items-center justify-center gap-2 px-5 h-10 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                {upgrading ? 'Connecting Google…' : 'Register with Google'}
              </button>
              {friendError ? (
                <p className="text-xs text-red-600 dark:text-red-400">{friendError}</p>
              ) : null}
            </div>
          )}

          {tab === 'friends' && profile.isRegistered && (
            <div className="space-y-5">
              {friendError ? (
                <p className="text-xs text-red-600 dark:text-red-400 px-1">{friendError}</p>
              ) : null}

              {incomingFriends.length > 0 ? (
                <section className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--nook-text-muted)]">
                    Friend requests ({incomingFriends.length})
                  </p>
                  {incomingFriends.map((req) => {
                    const liveFrom = directoryByUid.get(req.fromUid);
                    const fromName = liveFrom?.guestName || req.fromName;
                    const fromTheme = liveFrom?.themeIndex ?? req.fromThemeIndex;
                    const fromPhoto = liveFrom?.photoDataUrl ?? req.fromPhoto;
                    const isBusy = busyFriendId === req.id;
                    return (
                      <div
                        key={req.id}
                        className="rounded-2xl p-3 bg-[var(--nook-surface-muted)] flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar
                            name={fromName}
                            themeIndex={fromTheme}
                            photoDataUrl={fromPhoto}
                            size="sm"
                          />
                          <span className="text-sm font-semibold truncate">{fromName}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              setBusyFriendId(req.id);
                              setFriendError(null);
                              try {
                                await onAcceptFriend(req);
                              } catch (err) {
                                setFriendError(
                                  err instanceof Error ? err.message : 'Could not accept friend request.'
                                );
                              } finally {
                                setBusyFriendId(null);
                              }
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5 inline mr-1" />
                            {isBusy ? 'Adding…' : 'Accept'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              setBusyFriendId(req.id);
                              setFriendError(null);
                              try {
                                await onDeclineOrRemoveFriend(req);
                              } catch (err) {
                                setFriendError(
                                  err instanceof Error ? err.message : 'Could not decline request.'
                                );
                              } finally {
                                setBusyFriendId(null);
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-xl border border-[var(--nook-border)] text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </section>
              ) : null}

              <section className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--nook-text-muted)]">
                  Your Friends ({friends.length})
                </p>
                {friends.length === 0 ? (
                  <p className="text-xs text-[var(--nook-text-muted)]">
                    No friends added yet. Accept a friend or 1-to-1 chat request to add friends here.
                  </p>
                ) : (
                  friends.map((friend) => {
                    const isBusy = busyFriendId === friend.uid;
                    const liveProf = directoryByUid.get(friend.uid);
                    return (
                      <div
                        key={friend.uid}
                        className="rounded-2xl p-3 bg-[var(--nook-surface-muted)] flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onSelectPerson({
                              uid: friend.uid,
                              guestName: friend.guestName,
                              themeIndex: friend.themeIndex,
                              photoDataUrl: friend.photoDataUrl,
                              isRegistered: Boolean(liveProf?.isRegistered),
                            })
                          }
                          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
                          title={`View ${friend.guestName}'s profile`}
                        >
                          <div className="relative shrink-0">
                            <Avatar
                              name={friend.guestName}
                              themeIndex={friend.themeIndex}
                              photoDataUrl={friend.photoDataUrl}
                              size="sm"
                            />
                            {friend.isOnline ? (
                              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-[var(--nook-surface-muted)]" />
                            ) : null}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate group-hover:underline">
                              {friend.guestName}
                            </p>
                            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                              <UserCheck className="w-3 h-3" />
                              {friend.isOnline ? 'Friend · Online' : 'Friend'}
                            </p>
                          </div>
                        </button>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              setBusyFriendId(friend.uid);
                              try {
                                await onOpenDirectChatFromFriend(friend);
                                onClose();
                              } finally {
                                setBusyFriendId(null);
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-semibold cursor-pointer inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <MessageSquarePlus className="w-3.5 h-3.5" />
                            Chat
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              setBusyFriendId(friend.uid);
                              try {
                                await onRemoveFriend(friend);
                              } finally {
                                setBusyFriendId(null);
                              }
                            }}
                            className="px-2 py-1.5 rounded-xl border border-[var(--nook-border)] text-xs text-[var(--nook-text-muted)] hover:text-red-500 cursor-pointer disabled:opacity-50"
                          >
                            Remove
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              onBlockUser({ uid: friend.uid, guestName: friend.guestName })
                            }
                            className="w-8 h-8 rounded-xl border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-300 flex items-center justify-center hover:bg-red-500/15 cursor-pointer disabled:opacity-50"
                            title={`Block ${friend.guestName}`}
                            aria-label={`Block ${friend.guestName}`}
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </section>

              {sentFriends.length > 0 ? (
                <section className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--nook-text-muted)]">
                    Sent requests ({sentFriends.length})
                  </p>
                  {sentFriends.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-2xl p-3 bg-[var(--nook-surface-muted)] flex items-center justify-between gap-2 opacity-80"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar
                          name={req.toName}
                          themeIndex={req.toThemeIndex}
                          photoDataUrl={req.toPhoto}
                          size="sm"
                        />
                        <span className="text-sm font-medium truncate">{req.toName}</span>
                      </div>
                      <span className="text-[11px] text-[var(--nook-text-muted)]">Pending</span>
                    </div>
                  ))}
                </section>
              ) : null}

              <section className="space-y-2 pt-2 border-t border-[var(--nook-border)]">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--nook-text-muted)]">
                  Find Members
                </p>
                <input
                  type="text"
                  value={friendSearch}
                  onChange={(e) => setFriendSearch(e.target.value)}
                  placeholder="Search by Name or @Nook ID…"
                  className="w-full h-9 px-3 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)]"
                />
                <div className="space-y-1.5 max-h-40 overflow-y-auto nook-scroll">
                  {discoverableMembers.length === 0 ? (
                    <p className="text-xs text-[var(--nook-text-muted)] py-2">
                      No matching members found.
                    </p>
                  ) : (
                    discoverableMembers.slice(0, 12).map((u) => (
                      <div
                        key={u.uid}
                        className="rounded-xl p-2.5 bg-[var(--nook-surface-muted)] flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onSelectPerson({
                              uid: u.uid,
                              guestName: u.guestName,
                              themeIndex: u.themeIndex,
                              photoDataUrl: u.photoDataUrl,
                              isRegistered: u.isRegistered,
                            })
                          }
                          className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
                          title={`View ${u.guestName}'s profile`}
                        >
                          <Avatar
                            name={u.guestName}
                            themeIndex={u.themeIndex}
                            photoDataUrl={u.photoDataUrl}
                            size="xs"
                          />
                          <span className="text-xs font-semibold truncate group-hover:underline">
                            {u.guestName}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onSendFriendRequest(u)}
                          className="px-2.5 py-1 rounded-lg bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <UserPlus className="w-3 h-3" />
                          Add
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          )}

          {tab === 'blocked' && (
            <div className="space-y-3">
              {blockedUsers.length === 0 ? (
                <div className="rounded-2xl p-6 bg-[var(--nook-surface-muted)] text-center space-y-1.5">
                  <Ban className="w-7 h-7 mx-auto text-[var(--nook-text-muted)]" />
                  <p className="text-sm font-semibold">No blocked users</p>
                  <p className="text-xs text-[var(--nook-text-muted)]">
                    Blocking a user hides their messages, typing indicators, video tiles, and direct chat requests across all rooms.
                  </p>
                </div>
              ) : (
                blockedUsers.map((b) => (
                  <div
                    key={b.blockedUid}
                    className="rounded-2xl p-3 bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{b.blockedGuestName}</p>
                      <p className="text-[11px] text-[var(--nook-text-muted)]">Blocked across all rooms</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onUnblockUser(b.blockedUid)}
                      className="px-3 py-1.5 rounded-xl border border-[var(--nook-border)] bg-[var(--nook-surface)] text-xs font-semibold hover:opacity-85 cursor-pointer shrink-0"
                    >
                      Unblock
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      <CameraCaptureModal
        isOpen={cameraOpen}
        mode="photo"
        title="Profile Photo Snap"
        onClose={() => setCameraOpen(false)}
        onCapturePhoto={(url) => setPhotoDataUrl(url)}
      />

      <ProfilePhotoViewerModal
        isOpen={photoViewerOpen}
        guestName={guestName || profile.guestName}
        themeIndex={themeIndex}
        photoDataUrl={photoDataUrl}
        onClose={() => setPhotoViewerOpen(false)}
      />
    </div>
  );
};
