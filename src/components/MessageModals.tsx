import React, { useState } from 'react';
import {
  AtSign,
  Ban,
  CheckCircle2,
  Flag,
  MessageSquarePlus,
  Shield,
  UserMinus,
  UserPlus,
  Users,
  Video,
  VolumeX,
  X,
  ZoomIn,
} from 'lucide-react';
import { ReportReason, RoomMember } from '../types/nook';
import { Avatar } from './Avatar';

/* ========================
 * Participants Modal
 * ======================== */
interface ParticipantsModalProps {
  isOpen: boolean;
  roomName: string;
  hostUid: string;
  members: RoomMember[];
  blockedUids: Set<string>;
  currentUid: string;
  onClose: () => void;
  onSelectPerson: (person: {
    uid: string;
    guestName: string;
    themeIndex: number;
    photoDataUrl?: string;
    isRegistered: boolean;
  }) => void;
}

export const ParticipantsModal: React.FC<ParticipantsModalProps> = ({
  isOpen,
  roomName,
  hostUid,
  members,
  blockedUids,
  currentUid,
  onClose,
  onSelectPerson,
}) => {
  if (!isOpen) return null;

  const visibleMembers = members.filter((m) => !blockedUids.has(m.uid));
  const online = visibleMembers.filter((m) => m.isOnline);
  const offline = visibleMembers.filter((m) => !m.isOnline);

  const renderRow = (m: RoomMember) => (
    <button
      key={m.uid}
      type="button"
      onClick={() => {
        if (m.uid === currentUid) return;
        onClose();
        onSelectPerson({
          uid: m.uid,
          guestName: m.guestName,
          themeIndex: m.themeIndex,
          photoDataUrl: m.photoDataUrl,
          isRegistered: m.isRegistered,
        });
      }}
      className={`w-full flex items-center justify-between gap-3 p-2.5 rounded-2xl text-left transition-colors ${
        m.uid === currentUid
          ? 'bg-[var(--nook-surface-muted)] cursor-default'
          : 'hover:bg-[var(--nook-surface-muted)] cursor-pointer'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <Avatar name={m.guestName} themeIndex={m.themeIndex} photoDataUrl={m.photoDataUrl} size="sm" />
        <div className="min-w-0">
          <p className="text-sm font-semibold truncate">
            {m.guestName} {m.uid === currentUid ? '(You)' : ''}
          </p>
          {m.isTyping && m.isOnline ? (
            <p className="text-[11px] font-medium text-[var(--nook-primary)]">Typing…</p>
          ) : (
            <p className="text-[11px] text-[var(--nook-text-muted)]">
              {m.isRegistered ? 'Registered' : 'Guest'}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {m.uid === hostUid ? (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 inline-flex items-center gap-1">
            <Shield className="w-2.5 h-2.5" />
            Host
          </span>
        ) : null}
        {m.inVideoStage && m.isOnline ? (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
            <Video className="w-2.5 h-2.5" />
            Video
          </span>
        ) : null}
      </div>
    </button>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
      <div className="w-full max-w-md max-h-[82dvh] flex flex-col rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--nook-border)]">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[var(--nook-primary)]" />
            <h2 className="font-display font-bold text-base truncate">{roomName} · Members</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--nook-surface-muted)] cursor-pointer"
            aria-label="Close members"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto nook-scroll space-y-5">
          <div className="space-y-1.5">
            <p className="px-2 text-xs font-semibold text-[var(--nook-text-muted)]">
              Online ({online.length})
            </p>
            {online.length === 0 ? (
              <p className="px-2 text-xs text-[var(--nook-text-muted)]">No online members yet.</p>
            ) : (
              online.map(renderRow)
            )}
          </div>

          {offline.length > 0 ? (
            <div className="space-y-1.5">
              <p className="px-2 text-xs font-semibold text-[var(--nook-text-muted)]">
                Offline / Recently Seen ({offline.length})
              </p>
              {offline.map(renderRow)}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

/* ========================
 * Member Profile Dialog (Pic, Username, One-Liner Status & Friend Count Only)
 * ======================== */
interface PersonDialogProps {
  person: {
    uid: string;
    guestName: string;
    nookId?: string;
    themeIndex: number;
    photoDataUrl?: string;
    isRegistered: boolean;
    statusText?: string;
    friendCount?: number;
  } | null;
  currentUserIsRegistered: boolean;
  isBlocked: boolean;
  directStatus: 'none' | 'pending' | 'active' | 'declined';
  friendStatus: 'none' | 'pending_sent' | 'pending_received' | 'friends';
  onClose: () => void;
  onRequestDirectChat: (person: NonNullable<PersonDialogProps['person']>) => Promise<void>;
  onFriendAction: (person: NonNullable<PersonDialogProps['person']>) => Promise<void>;
  onRemoveFriend: (person: NonNullable<PersonDialogProps['person']>) => Promise<void>;
  onUpgradeGoogle: () => void;
  onToggleBlock: (person: NonNullable<PersonDialogProps['person']>) => void;
}

export const PersonActionModal: React.FC<PersonDialogProps> = ({
  person,
  currentUserIsRegistered,
  isBlocked,
  directStatus,
  friendStatus,
  onClose,
  onRequestDirectChat,
  onFriendAction,
  onRemoveFriend,
  onUpgradeGoogle,
  onToggleBlock,
}) => {
  const [busy, setBusy] = useState(false);
  const [photoViewerOpen, setPhotoViewerOpen] = useState(false);

  if (!person) return null;

  const friendCount = typeof person.friendCount === 'number' && person.friendCount >= 0 ? person.friendCount : 0;
  const trimmedStatus = person.isRegistered ? (person.statusText || '').trim() : '';

  return (
    <div
      className="fixed inset-0 z-[55] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--nook-border)]">
          <h3 className="font-display font-bold text-base">Profile</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--nook-surface-muted)] cursor-pointer"
            aria-label="Close profile"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Focused Public Profile Card: Pic, Username, Registered One-Liner Status & Friend Count Only */}
          <div className="flex flex-col items-center text-center space-y-2.5">
            <button
              type="button"
              onClick={() => setPhotoViewerOpen(true)}
              className="relative group rounded-full cursor-pointer shrink-0 focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)]"
              title={person.photoDataUrl ? `View ${person.guestName}'s photo` : `View ${person.guestName}'s badge`}
              aria-label={`View ${person.guestName}'s photo`}
            >
              <Avatar
                name={person.guestName}
                themeIndex={person.themeIndex}
                photoDataUrl={person.photoDataUrl}
                size="xl"
              />
              {person.photoDataUrl ? (
                <span className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xs flex items-center justify-center text-[var(--nook-primary)] group-hover:scale-110 transition-transform">
                  <ZoomIn className="w-3.5 h-3.5" />
                </span>
              ) : null}
            </button>

            <div className="space-y-1.5 max-w-full px-2">
              <p className="font-display font-bold text-lg truncate">{person.guestName}</p>
              {person.isRegistered && person.nookId ? (
                <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--nook-primary-soft)] border border-[var(--nook-primary)]/30 text-[11px] font-semibold text-[var(--nook-primary)]">
                  <AtSign className="w-3 h-3 shrink-0" />
                  <span className="font-mono-tabular">{person.nookId}</span>
                  <span className="text-[10px] opacity-75 font-sans">· Nook ID</span>
                </div>
              ) : null}
              {person.isRegistered ? (
                <p
                  className={`text-xs leading-snug break-words ${
                    trimmedStatus
                      ? 'text-[var(--nook-text)]'
                      : 'text-[var(--nook-text-muted)] italic'
                  }`}
                >
                  {trimmedStatus || 'No status set yet'}
                </p>
              ) : null}
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold text-[var(--nook-text-muted)]">
              <Users className="w-3.5 h-3.5 text-[var(--nook-primary)]" />
              <span className="font-mono-tabular text-[var(--nook-text)]">{friendCount}</span>
              <span>{friendCount === 1 ? 'Friend' : 'Friends'}</span>
            </div>
          </div>

          <div className="space-y-2 pt-1 border-t border-[var(--nook-border)]">
            <button
              type="button"
              disabled={busy || directStatus === 'declined' || directStatus === 'pending' || isBlocked}
              onClick={async () => {
                setBusy(true);
                try {
                  await onRequestDirectChat(person);
                  onClose();
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full h-10 px-4 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <MessageSquarePlus className="w-4 h-4" />
              {directStatus === 'active'
                ? 'Open 1-to-1 Private Chat'
                : directStatus === 'pending'
                ? 'Private Chat Request Pending'
                : directStatus === 'declined'
                ? 'Private Chat Declined (Locked)'
                : 'Request 1-to-1 Private Chat'}
            </button>

            {friendStatus === 'friends' ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onRemoveFriend(person);
                      onClose();
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="h-10 px-3 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold flex items-center justify-center gap-1.5 hover:border-red-500/40 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-50 cursor-pointer"
                >
                  <UserMinus className="w-4 h-4 shrink-0" />
                  <span>Remove Friend</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    onClose();
                    onToggleBlock(person);
                  }}
                  className="h-10 px-3 rounded-xl border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-red-500/15 disabled:opacity-50 cursor-pointer"
                >
                  <Ban className="w-4 h-4 shrink-0" />
                  <span>{isBlocked ? 'Unblock' : 'Block Friend'}</span>
                </button>
              </div>
            ) : (
              <>
                {!currentUserIsRegistered ? (
                  <button
                    type="button"
                    disabled={busy || isBlocked}
                    onClick={() => {
                      onClose();
                      onUpgradeGoogle();
                    }}
                    className="w-full h-10 px-4 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold flex items-center justify-center gap-2 hover:border-[var(--nook-primary)]/50 disabled:opacity-60 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4 text-[var(--nook-primary)]" />
                    Register with Google to Add Friends
                  </button>
                ) : !person.isRegistered ? (
                  <div className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-[11px] text-center text-[var(--nook-text-muted)]">
                    Friends require both users to be registered accounts.
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busy || friendStatus === 'pending_sent' || isBlocked}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await onFriendAction(person);
                        onClose();
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="w-full h-10 px-4 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    {friendStatus === 'pending_received' ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-[var(--nook-primary)]" />
                        Accept Friend Request
                      </>
                    ) : friendStatus === 'pending_sent' ? (
                      <>
                        <UserPlus className="w-4 h-4" />
                        Friend Request Sent
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-4 h-4 text-[var(--nook-primary)]" />
                        Add Friend
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onToggleBlock(person);
                  }}
                  className="w-full h-10 px-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-red-500/15 cursor-pointer"
                >
                  <Ban className="w-4 h-4" />
                  {isBlocked ? 'Unblock User' : 'Block User'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <ProfilePhotoViewerModal
        isOpen={photoViewerOpen}
        guestName={person.guestName}
        themeIndex={person.themeIndex}
        photoDataUrl={person.photoDataUrl}
        onClose={() => setPhotoViewerOpen(false)}
      />
    </div>
  );
};

/* ========================
 * Full-Screen Profile Photo Viewer Modal
 * ======================== */
export const ProfilePhotoViewerModal: React.FC<{
  isOpen: boolean;
  guestName: string;
  themeIndex: number;
  photoDataUrl?: string;
  onClose: () => void;
}> = ({ isOpen, guestName, themeIndex, photoDataUrl, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--nook-border)]">
          <p className="font-display font-bold text-sm truncate">{guestName}</p>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--nook-surface-muted)] cursor-pointer"
            aria-label="Close photo"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 bg-black/90 flex flex-col items-center justify-center min-h-[260px]">
          {photoDataUrl ? (
            <img
              src={photoDataUrl}
              alt={`${guestName}'s profile photo`}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[70dvh] rounded-2xl object-contain"
            />
          ) : (
            <div className="flex flex-col items-center gap-3 py-6">
              <Avatar name={guestName} themeIndex={themeIndex} size="xl" />
              <p className="text-xs text-white/70">No profile photo uploaded yet</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ========================
 * Report Message Modal
 * ======================== */
interface ReportModalProps {
  isOpen: boolean;
  reportedName: string;
  snippet: string;
  onClose: () => void;
  onSubmit: (reason: ReportReason, details: string) => Promise<void>;
}

const REPORT_REASONS: ReportReason[] = [
  'Spam',
  'Harassment',
  'Inappropriate content',
  'Hate speech',
  'Other',
];

export const ReportMessageModal: React.FC<ReportModalProps> = ({
  isOpen,
  reportedName,
  snippet,
  onClose,
  onSubmit,
}) => {
  const [reason, setReason] = useState<ReportReason>('Spam');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--nook-border)]">
          <div className="flex items-center gap-2">
            <Flag className="w-4 h-4 text-red-500" />
            <h3 className="font-display font-bold text-base">Report message</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--nook-surface-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await onSubmit(reason, details.trim().slice(0, 200));
              setDetails('');
              onClose();
            } finally {
              setBusy(false);
            }
          }}
          className="p-5 space-y-4"
        >
          <div className="rounded-2xl p-3 bg-[var(--nook-surface-muted)] text-xs space-y-1">
            <p className="font-semibold">From {reportedName}</p>
            <p className="text-[var(--nook-text-muted)] line-clamp-2">{snippet}</p>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-semibold">Reason</span>
            <div className="space-y-1.5">
              {REPORT_REASONS.map((r) => (
                <label
                  key={r}
                  className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[var(--nook-surface-muted)] text-xs font-medium cursor-pointer"
                >
                  <input
                    type="radio"
                    name="report-reason"
                    checked={reason === r}
                    onChange={() => setReason(r)}
                    className="accent-[var(--nook-primary)]"
                  />
                  <span>{r}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="report-details" className="font-semibold">
                Additional details (optional)
              </label>
              <span className="font-mono-tabular text-[var(--nook-text-muted)]">
                {details.length}/200
              </span>
            </div>
            <textarea
              id="report-details"
              maxLength={200}
              rows={2}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Share context for the Room Host or Admin…"
              className="w-full p-3 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)] resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[var(--nook-border)] text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Submitting…' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ========================
 * Mute User Modal (Host / Admin)
 * ======================== */
interface MuteModalProps {
  isOpen: boolean;
  targetName: string;
  onClose: () => void;
  onConfirmMute: (minutes: number, reason: string) => Promise<void>;
}

export const MuteUserModal: React.FC<MuteModalProps> = ({
  isOpen,
  targetName,
  onClose,
  onConfirmMute,
}) => {
  const [minutes, setMinutes] = useState(5);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
      <div className="w-full max-w-sm rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--nook-border)]">
          <div className="flex items-center gap-2">
            <VolumeX className="w-4 h-4 text-[var(--nook-primary)]" />
            <h3 className="font-display font-bold text-base">Temporarily mute</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--nook-surface-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await onConfirmMute(minutes, reason.trim().slice(0, 120));
              setReason('');
              onClose();
            } finally {
              setBusy(false);
            }
          }}
          className="p-5 space-y-4"
        >
          <p className="text-xs text-[var(--nook-text-muted)]">
            Mute <strong className="text-[var(--nook-text)]">{targetName}</strong> from posting in this room.
          </p>

          <div className="grid grid-cols-3 gap-2">
            {[
              { label: '5 min', value: 5 },
              { label: '15 min', value: 15 },
              { label: '1 hour', value: 60 },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setMinutes(opt.value)}
                className={`h-9 rounded-xl text-xs font-semibold border cursor-pointer ${
                  minutes === opt.value
                    ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] border-transparent'
                    : 'bg-[var(--nook-surface-muted)] border-[var(--nook-border)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            maxLength={120}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Optional reason (e.g. off-topic spam)"
            className="w-full h-10 px-3 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)]"
          />

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[var(--nook-border)] text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Muting…' : 'Mute Guest'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ========================
 * Video Player Modal
 * ======================== */
export const VideoPlayerModal: React.FC<{
  videoUrl: string | null;
  senderName?: string;
  onClose: () => void;
}> = ({ videoUrl, senderName, onClose }) => {
  if (!videoUrl) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--nook-border)]">
          <span className="font-display font-bold text-sm">
            {senderName ? `${senderName}'s Video Clip` : 'Video Clip'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--nook-surface-muted)] cursor-pointer"
            aria-label="Close video player"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="bg-black flex items-center justify-center">
          <video src={videoUrl} controls autoPlay playsInline className="w-full max-h-[78dvh]" />
        </div>
      </div>
    </div>
  );
};

/* ========================
 * Full-Screen Image Lightbox Modal
 * ======================== */
export const ImageLightboxModal: React.FC<{
  imageUrl: string | null;
  senderName?: string;
  caption?: string;
  onClose: () => void;
}> = ({ imageUrl, senderName, caption, onClose }) => {
  if (!imageUrl) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92dvh] flex flex-col rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--nook-border)] shrink-0">
          <div className="min-w-0">
            <p className="font-display font-bold text-sm truncate">
              {senderName ? `Photo from ${senderName}` : 'Shared Photo'}
            </p>
            {caption ? (
              <p className="text-xs text-[var(--nook-text-muted)] truncate">{caption}</p>
            ) : null}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={imageUrl}
              download={`nook-photo-${Date.now()}.jpg`}
              className="px-3 py-1.5 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold hover:opacity-85"
            >
              Save
            </a>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--nook-surface-muted)] cursor-pointer"
              aria-label="Close image preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 min-h-0 bg-black/95 flex items-center justify-center p-2 sm:p-4 overflow-auto">
          <img
            src={imageUrl}
            alt={caption || 'Shared photo'}
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[78dvh] object-contain rounded-xl"
          />
        </div>
      </div>
    </div>
  );
};

/* ========================
 * Reusable Confirm Dialog
 * ======================== */
export const ConfirmDialog: React.FC<{
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => Promise<void> | void;
  onCancel: () => void;
}> = ({
  isOpen,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}) => {
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xl p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="font-display font-bold text-lg">{title}</h3>
        <p className="text-sm text-[var(--nook-text-muted)] leading-relaxed">{message}</p>
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="px-4 py-2 rounded-xl border border-[var(--nook-border)] text-xs font-semibold cursor-pointer hover:bg-[var(--nook-surface-muted)]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
              } finally {
                setBusy(false);
              }
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50 ${
              destructive
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)]'
            }`}
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
