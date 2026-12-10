import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Lock,
  LogOut,
  Mail,
  Maximize2,
  MessageSquarePlus,
  Mic,
  MicOff,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  PhoneIncoming,
  PhoneOff,
  UserCheck,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  arrayUnion,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  ChatMessage,
  CustomSticker,
  DirectCall,
  DirectChat,
  FriendRequest,
  MessageType,
  PublicProfile,
  ReplyPayload,
  StickerKind,
  StickerPayload,
  StickerShape,
} from '../types/nook';
import { playCallConnectedChime } from '../utils/ringtone';
import { useSpeakingDetector } from '../utils/speaking';
import { Avatar } from './Avatar';
import { SpeakingMovingIcon, SpeakingWaveBars, VideoTileStatusOverlay } from './CallStatusOverlay';
import { AddFriendsToCallModal } from './FriendCallPanel';
import { MessageStream } from './MessageStream';

export interface FriendSummary {
  requestId: string;
  uid: string;
  guestName: string;
  themeIndex: number;
  photoDataUrl?: string;
  isOnline: boolean;
}

/* ============================
 * Reusable Friends & 1-to-1 Chats List (Hub & Sidebar)
 * ============================ */
interface FriendsChatsListProps {
  compact?: boolean;
  currentUid: string;
  activeDirectChatId: string | null;
  friends: FriendSummary[];
  activeChats: DirectChat[];
  unreadDirectIds: Set<string>;
  profilesByUid: Map<string, PublicProfile>;
  pendingFriendCount: number;
  pendingDirectCount: number;
  onOpenChat: (chat: DirectChat) => void;
  onOpenFriendChat: (friend: FriendSummary) => Promise<void>;
  onOpenInbox: () => void;
  onOpenFriendsTab: () => void;
}

export const FriendsChatsList: React.FC<FriendsChatsListProps> = ({
  compact = false,
  currentUid,
  activeDirectChatId,
  friends,
  activeChats,
  unreadDirectIds,
  profilesByUid,
  pendingFriendCount,
  pendingDirectCount,
  onOpenChat,
  onOpenFriendChat,
  onOpenInbox,
  onOpenFriendsTab,
}) => {
  const [openingUid, setOpeningUid] = useState<string | null>(null);
  const friendUids = new Set(friends.map((f) => f.uid));
  const chatByOtherUid = new Map<string, DirectChat>();
  activeChats.forEach((c) => {
    const otherUid = c.requesterUid === currentUid ? c.recipientUid : c.requesterUid;
    chatByOtherUid.set(otherUid, c);
  });

  // Non-friend active 1-to-1 chats (e.g., guest-to-guest or non-friend accepted chat requests)
  const nonFriendChats = activeChats.filter((c) => {
    const otherUid = c.requesterUid === currentUid ? c.recipientUid : c.requesterUid;
    return !friendUids.has(otherUid);
  });

  const totalPending = pendingFriendCount + pendingDirectCount;
  if (friends.length === 0 && nonFriendChats.length === 0 && totalPending === 0) {
    return null;
  }

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="font-display font-bold text-xs uppercase tracking-wider text-[var(--nook-text-muted)] flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-[var(--nook-primary)]" />
          Friends &amp; 1-to-1 Chats
        </h2>
        <div className="flex items-center gap-1.5">
          {totalPending > 0 ? (
            <button
              type="button"
              onClick={onOpenInbox}
              className="px-2 py-0.5 rounded-full bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-[10px] font-bold cursor-pointer hover:opacity-90"
            >
              {totalPending} new request{totalPending > 1 ? 's' : ''}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onOpenFriendsTab}
            className="text-[11px] font-semibold text-[var(--nook-primary)] hover:underline cursor-pointer"
          >
            Manage
          </button>
        </div>
      </div>

      {friends.length === 0 && nonFriendChats.length === 0 ? (
        <button
          type="button"
          onClick={onOpenInbox}
          className="w-full text-left rounded-2xl p-3 bg-[var(--nook-primary-soft)] border border-[var(--nook-primary)]/30 text-xs font-semibold text-[var(--nook-primary)] hover:opacity-90 cursor-pointer"
        >
          You have {totalPending} pending request{totalPending > 1 ? 's' : ''} — tap to review &amp; accept
        </button>
      ) : (
        <div className={compact ? 'space-y-1.5' : 'grid grid-cols-1 md:grid-cols-2 gap-2.5'}>
          {friends.map((friend) => {
            const linkedChat = chatByOtherUid.get(friend.uid);
            const isSelected = Boolean(linkedChat && activeDirectChatId === linkedChat.id);
            const hasUnread = Boolean(linkedChat && unreadDirectIds.has(linkedChat.id));
            return (
              <button
                key={friend.uid}
                type="button"
                disabled={openingUid === friend.uid}
                onClick={async () => {
                  if (linkedChat) {
                    onOpenChat(linkedChat);
                    return;
                  }
                  setOpeningUid(friend.uid);
                  try {
                    await onOpenFriendChat(friend);
                  } finally {
                    setOpeningUid(null);
                  }
                }}
                className={`w-full text-left rounded-2xl p-2.5 sm:p-3 border transition-all flex items-center gap-3 cursor-pointer disabled:opacity-60 ${
                  isSelected
                    ? 'bg-[var(--nook-primary-soft)] border-[var(--nook-primary)]'
                    : 'bg-[var(--nook-surface)] border-[var(--nook-border)] hover:bg-[var(--nook-surface-muted)]'
                }`}
              >
                <div className="relative shrink-0">
                  <Avatar
                    name={friend.guestName}
                    themeIndex={friend.themeIndex}
                    photoDataUrl={friend.photoDataUrl}
                    size="sm"
                  />
                  {friend.isOnline ? (
                    <span
                      className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[var(--nook-surface)]"
                      title="Online"
                    />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-display font-bold text-sm truncate text-[var(--nook-text)]">
                      {friend.guestName}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0">
                      Friend
                    </span>
                  </div>
                  <p className="text-xs text-[var(--nook-text-muted)] truncate">
                    {openingUid === friend.uid
                      ? 'Opening 1-to-1 chat…'
                      : linkedChat?.lastMessageText || 'Tap to chat 1-to-1'}
                  </p>
                </div>
                {hasUnread ? (
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--nook-primary)] shrink-0" title="New messages" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-[var(--nook-primary)]/75 shrink-0" />
                )}
              </button>
            );
          })}

          {nonFriendChats.map((chat) => {
            const isReq = chat.requesterUid === currentUid;
            const otherUid = isReq ? chat.recipientUid : chat.requesterUid;
            const liveProf = profilesByUid.get(otherUid);
            const otherName = liveProf?.guestName || (isReq ? chat.recipientName : chat.requesterName);
            const otherTheme = liveProf?.themeIndex ?? (isReq ? chat.recipientThemeIndex : chat.requesterThemeIndex);
            const otherPhoto = liveProf?.photoDataUrl ?? (isReq ? chat.recipientPhoto : chat.requesterPhoto);
            const isSelected = activeDirectChatId === chat.id;
            const hasUnread = unreadDirectIds.has(chat.id);
            return (
              <button
                key={chat.id}
                type="button"
                onClick={() => onOpenChat(chat)}
                className={`w-full text-left rounded-2xl p-2.5 sm:p-3 border transition-all flex items-center gap-3 cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--nook-primary-soft)] border-[var(--nook-primary)]'
                    : 'bg-[var(--nook-surface)] border-[var(--nook-border)] hover:bg-[var(--nook-surface-muted)]'
                }`}
              >
                <div className="relative shrink-0">
                  <Avatar name={otherName} themeIndex={otherTheme} photoDataUrl={otherPhoto} size="sm" />
                  {liveProf?.isOnline ? (
                    <span
                      className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[var(--nook-surface)]"
                      title="Online"
                    />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-display font-bold text-sm truncate text-[var(--nook-text)]">
                    {otherName}
                  </p>
                  <p className="text-xs text-[var(--nook-text-muted)] truncate">
                    {chat.lastMessageText || 'Private 1-to-1 chat ready'}
                  </p>
                </div>
                {hasUnread ? (
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--nook-primary)] shrink-0" title="New messages" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-[var(--nook-primary)]/75 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};

/* ============================
 * Direct Chats Inbox Modal
 * ============================ */
interface DirectInboxModalProps {
  isOpen: boolean;
  currentUid: string;
  currentUserIsRegistered: boolean;
  chats: DirectChat[];
  friendRequests: FriendRequest[];
  friends: FriendSummary[];
  unreadDirectIds: Set<string>;
  profilesByUid: Map<string, PublicProfile>;
  blockedUids: Set<string>;
  backgroundRoomName?: string | null;
  onClose: () => void;
  onUpgradeGoogle: () => void;
  onAcceptRequest: (chat: DirectChat) => Promise<void>;
  onDeclineRequest: (chat: DirectChat) => Promise<void>;
  onAcceptFriendRequest: (req: FriendRequest) => Promise<void>;
  onDeclineFriendRequest: (req: FriendRequest) => Promise<void>;
  onOpenFriendChat: (friend: FriendSummary) => Promise<void>;
  onOpenChat: (chat: DirectChat) => void;
  onSelectPerson: (person: {
    uid: string;
    guestName: string;
    themeIndex: number;
    photoDataUrl?: string;
    isRegistered: boolean;
  }) => void;
}

export const DirectInboxModal: React.FC<DirectInboxModalProps> = ({
  isOpen,
  currentUid,
  currentUserIsRegistered,
  chats,
  friendRequests,
  friends,
  unreadDirectIds,
  profilesByUid,
  blockedUids,
  backgroundRoomName,
  onClose,
  onUpgradeGoogle,
  onAcceptRequest,
  onDeclineRequest,
  onAcceptFriendRequest,
  onDeclineFriendRequest,
  onOpenFriendChat,
  onOpenChat,
  onSelectPerson,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!isOpen) return null;

  const visibleChats = chats.filter((c) => {
    const otherUid = c.participants.find((id) => id !== currentUid);
    return otherUid && !blockedUids.has(otherUid);
  });

  const incomingFriendRequests = friendRequests.filter(
    (r) => r.status === 'pending' && r.toUid === currentUid && !blockedUids.has(r.fromUid)
  );
  const incoming = visibleChats.filter(
    (c) => c.status === 'pending' && c.recipientUid === currentUid
  );
  const active = visibleChats.filter((c) => c.status === 'active');
  const unreadActive = active
    .filter((c) => unreadDirectIds.has(c.id))
    .sort((a, b) => (b.lastMessageAt?.toMillis?.() || 0) - (a.lastMessageAt?.toMillis?.() || 0));
  const sent = visibleChats.filter(
    (c) => c.status === 'pending' && c.requesterUid === currentUid
  );

  const getOther = (c: DirectChat) => {
    const isReq = c.requesterUid === currentUid;
    const otherUid = isReq ? c.recipientUid : c.requesterUid;
    const live = profilesByUid.get(otherUid);
    return {
      uid: otherUid,
      name: live?.guestName || (isReq ? c.recipientName : c.requesterName),
      themeIndex: live?.themeIndex ?? (isReq ? c.recipientThemeIndex : c.requesterThemeIndex),
      photo: live?.photoDataUrl ?? (isReq ? c.recipientPhoto : c.requesterPhoto),
      isOnline: Boolean(live?.isOnline),
    };
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[84dvh] flex flex-col rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--nook-border)]">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-[var(--nook-primary)]" />
            <h2 className="font-display font-bold text-base">Direct Chats &amp; Friends</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--nook-surface-muted)] cursor-pointer"
            aria-label="Close inbox"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {backgroundRoomName ? (
          <div className="px-4 py-2 bg-emerald-500/10 border-b border-emerald-500/20 flex items-center gap-2 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <span className="truncate">
              <strong>{backgroundRoomName}</strong> stays active in the background while you read &amp; reply.
            </span>
          </div>
        ) : null}

        <div className="p-4 overflow-y-auto nook-scroll space-y-5">
          {/* Highlighted New Unread Messages right at the top */}
          {unreadActive.length > 0 ? (
            <section className="space-y-2">
              <h3 className="px-1 text-xs font-bold uppercase tracking-wider text-[var(--nook-primary)] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[var(--nook-primary)] animate-pulse" />
                New messages ({unreadActive.length})
              </h3>
              {unreadActive.map((chat) => {
                const other = getOther(chat);
                return (
                  <button
                    key={`unread-${chat.id}`}
                    type="button"
                    onClick={() => {
                      onOpenChat(chat);
                      onClose();
                    }}
                    className="w-full rounded-2xl p-3 bg-[var(--nook-primary-soft)] border border-[var(--nook-primary)]/40 hover:opacity-95 flex items-center justify-between gap-3 text-left cursor-pointer transition-opacity"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative shrink-0">
                        <Avatar
                          name={other.name}
                          themeIndex={other.themeIndex}
                          photoDataUrl={other.photo}
                          size="sm"
                        />
                        {other.isOnline ? (
                          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-[var(--nook-surface)]" />
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold truncate text-[var(--nook-text)]">
                          {other.name}
                        </p>
                        <p className="text-xs font-medium text-[var(--nook-text)]/85 truncate">
                          {chat.lastMessageText || 'Sent you a new message'}
                        </p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-[10px] font-bold shrink-0">
                      Reply
                    </span>
                  </button>
                );
              })}
            </section>
          ) : null}

          {/* Incoming Friend Requests */}
          {incomingFriendRequests.length > 0 ? (
            <section className="space-y-2">
              <h3 className="px-1 text-xs font-bold uppercase tracking-wider text-[var(--nook-text-muted)]">
                Friend requests ({incomingFriendRequests.length})
              </h3>
              {incomingFriendRequests.map((req) => {
                const live = profilesByUid.get(req.fromUid);
                const fromName = live?.guestName || req.fromName;
                const fromTheme = live?.themeIndex ?? req.fromThemeIndex;
                const fromPhoto = live?.photoDataUrl ?? req.fromPhoto;
                return (
                  <div
                    key={req.id}
                    className="rounded-2xl p-3 bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onSelectPerson({
                          uid: req.fromUid,
                          guestName: fromName,
                          themeIndex: fromTheme,
                          photoDataUrl: fromPhoto,
                          isRegistered: Boolean(live?.isRegistered),
                        })
                      }
                      className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
                      title={`View ${fromName}'s profile`}
                    >
                      <Avatar
                        name={fromName}
                        themeIndex={fromTheme}
                        photoDataUrl={fromPhoto}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate group-hover:underline">
                          {fromName}
                        </p>
                        <p className="text-[11px] text-[var(--nook-text-muted)]">
                          Sent you a friend request
                        </p>
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {currentUserIsRegistered ? (
                        <>
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={async () => {
                              setBusyId(req.id);
                              try {
                                await onAcceptFriendRequest(req);
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {busyId === req.id ? 'Adding…' : 'Accept'}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={async () => {
                              setBusyId(req.id);
                              try {
                                await onDeclineFriendRequest(req);
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-xl border border-[var(--nook-border)] text-xs font-semibold hover:bg-red-500/10 text-red-600 dark:text-red-400 cursor-pointer disabled:opacity-50"
                          >
                            Decline
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onUpgradeGoogle();
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-semibold cursor-pointer"
                        >
                          Register to Accept
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>
          ) : null}

          {/* Incoming 1-to-1 Chat Requests */}
          <section className="space-y-2">
            <h3 className="px-1 text-xs font-bold uppercase tracking-wider text-[var(--nook-text-muted)]">
              Incoming 1-to-1 requests ({incoming.length})
            </h3>
            {incoming.length === 0 ? (
              <p className="px-2 text-xs text-[var(--nook-text-muted)]">No pending chat requests.</p>
            ) : (
              incoming.map((chat) => {
                const other = getOther(chat);
                return (
                  <div
                    key={chat.id}
                    className="rounded-2xl p-3 bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onSelectPerson({
                          uid: other.uid,
                          guestName: other.name,
                          themeIndex: other.themeIndex,
                          photoDataUrl: other.photo,
                          isRegistered: Boolean(profilesByUid.get(other.uid)?.isRegistered),
                        })
                      }
                      className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
                      title={`View ${other.name}'s profile`}
                    >
                      <Avatar
                        name={other.name}
                        themeIndex={other.themeIndex}
                        photoDataUrl={other.photo}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate group-hover:underline">
                          {other.name}
                        </p>
                        <p className="text-[11px] text-[var(--nook-text-muted)]">
                          Wants a 1-to-1 private chat
                        </p>
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === chat.id}
                        onClick={async () => {
                          setBusyId(chat.id);
                          try {
                            await onAcceptRequest(chat);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-semibold cursor-pointer"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={busyId === chat.id}
                        onClick={async () => {
                          setBusyId(chat.id);
                          try {
                            await onDeclineRequest(chat);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-xl border border-[var(--nook-border)] text-xs font-semibold hover:bg-red-500/10 text-red-600 dark:text-red-400 cursor-pointer"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </section>

          {/* Friends List */}
          {friends.length > 0 ? (
            <section className="space-y-2">
              <h3 className="px-1 text-xs font-bold uppercase tracking-wider text-[var(--nook-text-muted)]">
                Your Friends ({friends.length})
              </h3>
              {friends.map((friend) => (
                <div
                  key={friend.uid}
                  className="rounded-2xl p-3 bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() =>
                      onSelectPerson({
                        uid: friend.uid,
                        guestName: friend.guestName,
                        themeIndex: friend.themeIndex,
                        photoDataUrl: friend.photoDataUrl,
                        isRegistered: Boolean(profilesByUid.get(friend.uid)?.isRegistered),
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
                  <button
                    type="button"
                    disabled={busyId === friend.uid}
                    onClick={async () => {
                      setBusyId(friend.uid);
                      try {
                        await onOpenFriendChat(friend);
                        onClose();
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    Chat
                  </button>
                </div>
              ))}
            </section>
          ) : null}

          {/* Active Chats */}
          <section className="space-y-2">
            <h3 className="px-1 text-xs font-bold uppercase tracking-wider text-[var(--nook-text-muted)]">
              Active 1-to-1 chats ({active.length})
            </h3>
            {active.length === 0 ? (
              <p className="px-2 text-xs text-[var(--nook-text-muted)]">
                No active private chats yet. Tap any guest’s name in a room or chat with a friend.
              </p>
            ) : (
              active.map((chat) => {
                const other = getOther(chat);
                const hasUnread = unreadDirectIds.has(chat.id);
                return (
                  <button
                    key={chat.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenChat(chat);
                    }}
                    className="w-full text-left rounded-2xl p-3 bg-[var(--nook-surface-muted)] hover:opacity-90 border border-[var(--nook-border)] flex items-center gap-3 cursor-pointer"
                  >
                    <div className="relative shrink-0">
                      <Avatar
                        name={other.name}
                        themeIndex={other.themeIndex}
                        photoDataUrl={other.photo}
                        size="sm"
                      />
                      {other.isOnline ? (
                        <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-[var(--nook-surface-muted)]" />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate">{other.name}</p>
                      <p className="text-xs text-[var(--nook-text-muted)] truncate">
                        {chat.lastMessageText || 'Private 1-to-1 room ready'}
                      </p>
                    </div>
                    {hasUnread ? (
                      <span className="w-2.5 h-2.5 rounded-full bg-[var(--nook-primary)] shrink-0" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-[var(--nook-primary)] shrink-0" />
                    )}
                  </button>
                );
              })
            )}
          </section>

          {/* Sent Requests */}
          {sent.length > 0 ? (
            <section className="space-y-2">
              <h3 className="px-1 text-xs font-bold uppercase tracking-wider text-[var(--nook-text-muted)]">
                Sent requests ({sent.length})
              </h3>
              {sent.map((chat) => {
                const other = getOther(chat);
                return (
                  <div
                    key={chat.id}
                    className="rounded-2xl p-3 bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] flex items-center justify-between gap-3 opacity-80"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        name={other.name}
                        themeIndex={other.themeIndex}
                        photoDataUrl={other.photo}
                        size="sm"
                      />
                      <span className="text-sm font-medium truncate">{other.name}</span>
                    </div>
                    <span className="text-[11px] font-medium text-[var(--nook-text-muted)] shrink-0">
                      Pending
                    </span>
                  </div>
                );
              })}
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
};

/* ============================
 * 1-to-1 WebRTC Call Panel
 * ============================ */
const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
  ],
  iceCandidatePoolSize: 6,
  bundlePolicy: 'max-bundle',
  rtcpMuxPolicy: 'require',
};

const DirectStreamVideo: React.FC<{
  stream: MediaStream;
  mirrored?: boolean;
  className?: string;
}> = ({ stream, mirrored = false, className = '' }) => {
  const ref = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    el.muted = true;
    void el.play().catch(() => {});
  }, [stream]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      className={`w-full h-full object-contain ${mirrored ? 'scale-x-[-1]' : ''} ${className}`}
    />
  );
};

interface DirectCallPanelProps {
  chatId: string;
  call: DirectCall;
  currentUid: string;
  currentName?: string;
  currentThemeIndex?: number;
  currentPhoto?: string;
  otherUid: string;
  otherName: string;
  otherThemeIndex: number;
  otherPhoto?: string;
  isFriendChat?: boolean;
  friends?: FriendSummary[];
  onAddFriendsToCall?: (
    friendUids: string[],
    mode: 'audio' | 'video',
    keepVideoOn: boolean,
    directCallId: string
  ) => Promise<void>;
  onUpgradeToFriendCall?: (conferenceId: string, keepVideoOn: boolean) => void;
  autoAnswer?: { callId: string; withVideo: boolean } | null;
  onAutoAnswerHandled?: () => void;
  expandedCall: boolean;
  onToggleExpandCall: () => void;
  onCallEnded: () => void;
}

export const DirectCallPanel: React.FC<DirectCallPanelProps> = ({
  chatId,
  call,
  currentUid,
  currentName = 'You',
  currentThemeIndex = 0,
  currentPhoto,
  otherUid,
  otherName,
  otherThemeIndex,
  otherPhoto,
  isFriendChat = false,
  friends = [],
  onAddFriendsToCall,
  onUpgradeToFriendCall,
  autoAnswer,
  onAutoAnswerHandled,
  expandedCall,
  onToggleExpandCall,
  onCallEnded,
}) => {
  const isCaller = call.callerUid === currentUid;
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const addedCandidatesRef = useRef<Set<string>>(new Set());
  const pendingRemoteCandidatesRef = useRef<string[]>([]);
  const bufferedLocalCandidatesRef = useRef<string[]>([]);
  const callerDocCreatedRef = useRef(false);
  const answeringRef = useRef(false);
  const upgradedRef = useRef(false);
  const liveCallRef = useRef<DirectCall>(call);
  const onCallEndedRef = useRef(onCallEnded);
  onCallEndedRef.current = onCallEnded;
  const onUpgradeRef = useRef(onUpgradeToFriendCall);
  onUpgradeRef.current = onUpgradeToFriendCall;

  const [liveCall, setLiveCall] = useState<DirectCall>(call);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [camOff, setCamOff] = useState(call.mode === 'audio');
  const camOffRef = useRef(camOff);
  camOffRef.current = camOff;
  // Spacious personal call layout is exclusively for accepted friends; others stay compact for chat
  const [mobileCompact, setMobileCompact] = useState(!isFriendChat);
  const [enlargedTarget, setEnlargedTarget] = useState<'remote' | 'local' | null>(null);
  const [addFriendsOpen, setAddFriendsOpen] = useState(false);
  const [invitingFriends, setInvitingFriends] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connectionLabel, setConnectionLabel] = useState<string>('');

  const syncDirectMediaFlags = (nextMicMuted: boolean, nextCamOff: boolean) => {
    void updateDoc(doc(db, 'directChats', chatId, 'calls', call.id), {
      ...(isCaller
        ? { callerMicMuted: nextMicMuted, callerCamOff: nextCamOff }
        : { calleeMicMuted: nextMicMuted, calleeCamOff: nextCamOff }),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  };

  useEffect(() => {
    if (!enlargedTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEnlargedTarget(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enlargedTarget]);

  const syncParentActiveCall = async (
    status: 'ringing' | 'connected' | 'ended' | 'declined',
    startedAtMs?: number
  ) => {
    try {
      await updateDoc(doc(db, 'directChats', chatId), {
        activeCall:
          status === 'ended' || status === 'declined'
            ? null
            : {
                callId: call.id,
                callerUid: call.callerUid,
                calleeUid: call.calleeUid,
                callerName: call.callerName,
                mode: call.mode,
                status,
                startedAtMs: startedAtMs || Date.now(),
              },
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Ignore transient parent metadata sync errors
    }
  };

  const cleanup = () => {
    if (pcRef.current) {
      pcRef.current.ontrack = null;
      pcRef.current.onicecandidate = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    remoteStreamRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    addedCandidatesRef.current.clear();
    pendingRemoteCandidatesRef.current = [];
    bufferedLocalCandidatesRef.current = [];
    callerDocCreatedRef.current = false;
    answeringRef.current = false;
  };

  const flushRemoteCandidates = async (pc: RTCPeerConnection, extraCandidates: string[] = []) => {
    const all = [...pendingRemoteCandidatesRef.current, ...extraCandidates];
    pendingRemoteCandidatesRef.current = [];
    for (const raw of all) {
      if (!raw || addedCandidatesRef.current.has(raw)) continue;
      if (!pc.remoteDescription) {
        pendingRemoteCandidatesRef.current.push(raw);
        continue;
      }
      addedCandidatesRef.current.add(raw);
      try {
        await pc.addIceCandidate(new RTCIceCandidate(JSON.parse(raw)));
      } catch {
        // Ignore transient candidate mismatch
      }
    }
  };

  const attachRemoteTrackHandler = (pc: RTCPeerConnection) => {
    pc.ontrack = (ev) => {
      const incomingStream = ev.streams[0];
      if (incomingStream) {
        const nextStream = new MediaStream(incomingStream.getTracks());
        remoteStreamRef.current = nextStream;
        setRemoteStream(nextStream);
        return;
      }
      const nextStream = remoteStreamRef.current
        ? new MediaStream(remoteStreamRef.current.getTracks())
        : new MediaStream();
      if (!nextStream.getTracks().some((t) => t.id === ev.track.id)) {
        nextStream.addTrack(ev.track);
      }
      remoteStreamRef.current = nextStream;
      setRemoteStream(nextStream);
    };

    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      if (state === 'connected') {
        setConnectionLabel('');
      } else if (state === 'connecting') {
        setConnectionLabel('Connecting…');
      } else if (state === 'failed') {
        setConnectionLabel('Connection unstable — check network');
      }
    };
  };

  const acquireUserMedia = async (wantVideo: boolean): Promise<{ stream: MediaStream; hasVideo: boolean }> => {
    if (wantVideo) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 540 } },
        });
        return { stream, hasVideo: stream.getVideoTracks().length > 0 };
      } catch {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
          return { stream, hasVideo: stream.getVideoTracks().length > 0 };
        } catch {
          // Graceful fallback to audio-only when camera is unavailable
          const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          return { stream: audioOnly, hasVideo: false };
        }
      }
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    return { stream, hasVideo: false };
  };

  // Subscribe to call document updates
  useEffect(() => {
    const callRef = doc(db, 'directChats', chatId, 'calls', call.id);
    const unsub = onSnapshot(
      callRef,
      async (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as DirectCall;
        liveCallRef.current = data;
        setLiveCall(data);

        if (data.conferenceId && !upgradedRef.current) {
          upgradedRef.current = true;
          cleanup();
          onUpgradeRef.current?.(data.conferenceId, !camOffRef.current);
          return;
        }

        if (data.status === 'ended' || data.status === 'declined') {
          cleanup();
          onCallEndedRef.current();
          return;
        }

        const pc = pcRef.current;
        if (!pc) return;

        if (isCaller && data.answer && !pc.remoteDescription) {
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(JSON.parse(data.answer)));
            playCallConnectedChime();
          } catch {
            // Ignore duplicate remote desc
          }
        }

        const remoteCandidates = isCaller
          ? data.calleeCandidates || []
          : data.callerCandidates || [];
        await flushRemoteCandidates(pc, remoteCandidates);
      },
      (err) => {
        console.error('Direct call snapshot error:', err);
      }
    );

    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId, call.id]);

  // Caller sets up RTCPeerConnection + offer on mount (buffering ICE candidates until setDoc succeeds)
  useEffect(() => {
    if (!isCaller) return;
    let active = true;
    let ringTimeoutId: number | null = null;

    const startCaller = async () => {
      try {
        setError(null);
        const { stream, hasVideo } = await acquireUserMedia(call.mode === 'video');
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        setLocalStream(stream);
        setCamOff(!hasVideo);

        const pc = new RTCPeerConnection(ICE_SERVERS);
        pcRef.current = pc;
        stream.getTracks().forEach((t) => pc.addTrack(t, stream));
        attachRemoteTrackHandler(pc);

        const callRef = doc(db, 'directChats', chatId, 'calls', call.id);

        pc.onicecandidate = (ev) => {
          if (!ev.candidate || !active) return;
          const serialized = JSON.stringify(ev.candidate.toJSON());
          if (!callerDocCreatedRef.current) {
            if (bufferedLocalCandidatesRef.current.length < 60) {
              bufferedLocalCandidatesRef.current.push(serialized);
            }
            return;
          }
          void updateDoc(callRef, {
            callerCandidates: arrayUnion(serialized),
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        if (!active) return;

        const initialCandidates = bufferedLocalCandidatesRef.current.splice(0, 60);
        await setDoc(callRef, {
          id: call.id,
          chatId,
          callerUid: call.callerUid,
          calleeUid: call.calleeUid,
          callerName: call.callerName,
          mode: call.mode,
          status: 'ringing',
          offer: JSON.stringify(offer),
          callerCandidates: initialCandidates,
          calleeCandidates: [],
          callerMicMuted: false,
          callerCamOff: !hasVideo,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        callerDocCreatedRef.current = true;

        // Flush any ICE candidates gathered while setDoc was in flight
        if (bufferedLocalCandidatesRef.current.length > 0) {
          const extra = bufferedLocalCandidatesRef.current.splice(0, 60);
          void updateDoc(callRef, {
            callerCandidates: arrayUnion(...extra),
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }

        // Broadcast ringing alert to callee across the entire app
        await syncParentActiveCall('ringing', Date.now());

        // Auto-cancel unanswered call after 50 seconds
        ringTimeoutId = window.setTimeout(() => {
          if (!active) return;
          if (liveCallRef.current.status === 'ringing') {
            void handleEndOrDecline('ended');
          }
        }, 50_000);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Microphone/camera access denied.');
      }
    };

    void startCaller();
    return () => {
      active = false;
      if (ringTimeoutId) window.clearTimeout(ringTimeoutId);
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId, call.id]);

  const handleAnswer = async (withVideo: boolean) => {
    if (answeringRef.current || isCaller) return;
    answeringRef.current = true;
    try {
      setError(null);
      const wantVideo = liveCallRef.current.mode === 'video' && withVideo;
      const { stream, hasVideo } = await acquireUserMedia(wantVideo);
      localStreamRef.current = stream;
      setLocalStream(stream);
      setCamOff(!hasVideo);

      const pc = new RTCPeerConnection(ICE_SERVERS);
      pcRef.current = pc;
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      attachRemoteTrackHandler(pc);

      const callRef = doc(db, 'directChats', chatId, 'calls', call.id);
      let answerSent = false;
      const pendingCalleeCandidates: string[] = [];

      pc.onicecandidate = (ev) => {
        if (!ev.candidate) return;
        const serialized = JSON.stringify(ev.candidate.toJSON());
        if (!answerSent) {
          if (pendingCalleeCandidates.length < 60) {
            pendingCalleeCandidates.push(serialized);
          }
          return;
        }
        void updateDoc(callRef, {
          calleeCandidates: arrayUnion(serialized),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      };

      // Ensure we have the latest SDP offer & caller ICE candidates from Firestore
      let latestCall = liveCallRef.current;
      if (!latestCall.offer) {
        const snap = await getDoc(callRef);
        if (snap.exists()) {
          latestCall = snap.data() as DirectCall;
          liveCallRef.current = latestCall;
          setLiveCall(latestCall);
        }
      }
      if (!latestCall.offer) {
        throw new Error('Call offer is still loading. Please tap Answer again.');
      }

      await pc.setRemoteDescription(new RTCSessionDescription(JSON.parse(latestCall.offer)));
      await flushRemoteCandidates(pc, latestCall.callerCandidates || []);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      const initialCalleeCandidates = pendingCalleeCandidates.splice(0, 60);
      await updateDoc(callRef, {
        status: 'connected',
        answer: JSON.stringify(answer),
        calleeMicMuted: false,
        calleeCamOff: !hasVideo,
        ...(initialCalleeCandidates.length > 0
          ? { calleeCandidates: arrayUnion(...initialCalleeCandidates) }
          : {}),
        updatedAt: serverTimestamp(),
      });
      answerSent = true;

      if (pendingCalleeCandidates.length > 0) {
        const extra = pendingCalleeCandidates.splice(0, 60);
        void updateDoc(callRef, {
          calleeCandidates: arrayUnion(...extra),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      await syncParentActiveCall('connected');
      playCallConnectedChime();
    } catch (err) {
      answeringRef.current = false;
      setError(err instanceof Error ? err.message : 'Could not answer call.');
    }
  };

  // Trigger automatic 1-tap answer when user accepts from the global IncomingCallModal popup
  useEffect(() => {
    if (
      !isCaller &&
      autoAnswer &&
      autoAnswer.callId === call.id &&
      liveCall.status === 'ringing' &&
      !answeringRef.current
    ) {
      onAutoAnswerHandled?.();
      void handleAnswer(autoAnswer.withVideo);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoAnswer?.callId, autoAnswer?.withVideo, call.id, liveCall.status, isCaller]);

  const handleEndOrDecline = async (status: 'ended' | 'declined') => {
    cleanup();
    try {
      await updateDoc(doc(db, 'directChats', chatId, 'calls', call.id), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Ignore if already closed
    }
    await syncParentActiveCall(status);
    onCallEndedRef.current();
  };

  const toggleMic = () => {
    const next = !micMuted;
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    setMicMuted(next);
    syncDirectMediaFlags(next, camOff);
  };

  const toggleCam = () => {
    const videoTracks = localStreamRef.current?.getVideoTracks() || [];
    if (videoTracks.length === 0) {
      setError('You joined this call without a camera (audio only).');
      return;
    }
    const next = !camOff;
    videoTracks.forEach((t) => {
      t.enabled = !next;
    });
    setCamOff(next);
    syncDirectMediaFlags(micMuted, next);
  };

  const isVideoActive = liveCall.mode === 'video' && (liveCall.status === 'connected' || isCaller);
  const remoteMicMuted = Boolean(isCaller ? liveCall.calleeMicMuted : liveCall.callerMicMuted);
  const remoteCamOff = Boolean(isCaller ? liveCall.calleeCamOff : liveCall.callerCamOff);
  const remoteHasVideo = Boolean(
    remoteStream && remoteStream.getVideoTracks().some((t) => t.readyState === 'live')
  );
  const remoteVideoOpen = remoteHasVideo && !remoteCamOff;
  const localVideoOpen = Boolean(
    localStream && localStream.getVideoTracks().some((t) => t.readyState === 'live') && !camOff
  );
  const localSpeaking = useSpeakingDetector(localStream, micMuted);
  const remoteSpeaking = useSpeakingDetector(remoteStream, remoteMicMuted);
  const localSpeakingActive = localSpeaking && !micMuted;
  const remoteSpeakingActive = remoteSpeaking && !remoteMicMuted;

  // Keep mobile screen awake during active 1-to-1 call so OS sleep doesn't drop the connection
  useEffect(() => {
    let wakeLock: { release: () => Promise<void> } | null = null;
    const navWithWake = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    const acquireLock = async () => {
      try {
        if (document.visibilityState === 'visible' && navWithWake.wakeLock) {
          wakeLock = await navWithWake.wakeLock.request('screen');
        }
      } catch {
        // Ignore unsupported wake lock
      }
    };
    void acquireLock();
    const onVisChange = () => {
      if (document.visibilityState === 'visible') void acquireLock();
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      void wakeLock?.release().catch(() => {});
    };
  }, [call.id]);

  // Reactively bind local video element without resetting srcObject unnecessarily
  useEffect(() => {
    const el = localVideoRef.current;
    if (!el || !localStream || !localVideoOpen) return;
    if (el.srcObject !== localStream) {
      el.srcObject = localStream;
    }
    void el.play().catch(() => {});
  }, [localStream, localVideoOpen, isVideoActive, mobileCompact, expandedCall]);

  // Reactively bind remote video element (always muted; sound routes cleanly through remoteAudioRef)
  useEffect(() => {
    const el = remoteVideoRef.current;
    if (!el || !remoteStream || !remoteVideoOpen || !isVideoActive) return;
    if (el.srcObject !== remoteStream) {
      el.srcObject = remoteStream;
    }
    el.muted = true;
    void el.play().catch(() => {});
  }, [remoteStream, remoteVideoOpen, isVideoActive, mobileCompact, expandedCall]);

  // Reactively bind remote audio element (always mounted so voice never drops when video is off)
  useEffect(() => {
    const el = remoteAudioRef.current;
    if (!el || !remoteStream) return;
    if (el.srcObject !== remoteStream) {
      el.srcObject = remoteStream;
    }
    el.muted = speakerMuted;
    void el.play().catch(() => {});
  }, [remoteStream]);

  useEffect(() => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = speakerMuted;
    }
  }, [speakerMuted]);

  return (
    <section
      className={`flex flex-col bg-[var(--nook-surface)] border-b border-[var(--nook-border)] shrink-0 ${
        isVideoActive
          ? expandedCall
            ? 'w-full flex-1 lg:border-b-0'
            : 'w-full lg:w-[48%] xl:w-[54%] lg:h-full lg:border-b-0 lg:border-r'
          : 'w-full'
      }`}
    >
      <audio ref={remoteAudioRef} autoPlay playsInline muted={speakerMuted} className="hidden" />
      <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-[var(--nook-border)] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative shrink-0">
            <div
              className={`rounded-full transition-all ${
                remoteSpeakingActive
                  ? 'ring-2 ring-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.55)]'
                  : ''
              }`}
            >
              <Avatar name={otherName} themeIndex={otherThemeIndex} photoDataUrl={otherPhoto} size="sm" />
            </div>
            {remoteSpeakingActive ? (
              <span className="absolute -bottom-1 -right-1">
                <SpeakingMovingIcon size="sm" />
              </span>
            ) : null}
          </div>
          <div className="min-w-0">
            <p className="font-display font-bold text-sm truncate">{otherName}</p>
            <p className="text-xs text-[var(--nook-text-muted)] flex items-center gap-1.5 truncate">
              {liveCall.status === 'ringing' ? (
                <>
                  <PhoneIncoming className="w-3 h-3 text-[var(--nook-primary)] shrink-0" />
                  {isCaller
                    ? `Ringing (${liveCall.mode === 'video' ? 'Video' : 'Voice'})…`
                    : `Incoming ${liveCall.mode} call`}
                </>
              ) : remoteSpeakingActive ? (
                <>
                  <SpeakingWaveBars className="text-emerald-500 shrink-0" />
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    {otherName} is speaking
                  </span>
                </>
              ) : remoteMicMuted ? (
                <>
                  <MicOff className="w-3 h-3 text-red-500 shrink-0" />
                  <span className="text-red-600 dark:text-red-400 font-medium">
                    {otherName} muted mic
                  </span>
                </>
              ) : (
                connectionLabel ||
                `Connected · ${liveCall.mode === 'video' ? (camOff ? 'Audio Only' : 'Video Call') : 'Voice Call'}`
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isCaller && liveCall.status === 'ringing' ? (
            <>
              {liveCall.mode === 'video' ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleAnswer(true)}
                    className="inline-flex items-center gap-1 px-2.5 sm:px-3 h-9 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                    title="Answer with video"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>Video</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAnswer(false)}
                    className="inline-flex items-center gap-1 px-2.5 sm:px-3 h-9 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-semibold hover:opacity-90 cursor-pointer"
                    title="Answer with audio only (no video)"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Audio Only</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleAnswer(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  Answer
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleEndOrDecline('declined')}
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Decline</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={toggleMic}
                className={`w-9 h-9 rounded-xl flex items-center justify-center border cursor-pointer ${
                  micMuted
                    ? 'bg-red-500/15 border-red-500/30 text-red-600 dark:text-red-300'
                    : 'bg-[var(--nook-surface-muted)] border-[var(--nook-border)]'
                }`}
                title={micMuted ? 'Unmute microphone' : 'Mute microphone'}
                aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
              >
                {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              {liveCall.mode === 'video' ? (
                <button
                  type="button"
                  onClick={toggleCam}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center border cursor-pointer ${
                    camOff
                      ? 'bg-red-500/15 border-red-500/30 text-red-600 dark:text-red-300'
                      : 'bg-[var(--nook-surface-muted)] border-[var(--nook-border)]'
                  }`}
                  title={camOff ? 'Turn camera on' : 'Turn camera off (audio only)'}
                  aria-label={camOff ? 'Turn camera on' : 'Turn camera off (audio only)'}
                >
                  {camOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => setSpeakerMuted((m) => !m)}
                className={`w-9 h-9 rounded-xl flex items-center justify-center border cursor-pointer ${
                  speakerMuted
                    ? 'bg-red-500/15 border-red-500/30 text-red-600 dark:text-red-300'
                    : 'bg-[var(--nook-surface-muted)] border-[var(--nook-border)]'
                }`}
                title={speakerMuted ? 'Unmute call sound' : 'Mute call sound'}
                aria-label={speakerMuted ? 'Unmute call sound' : 'Mute call sound'}
              >
                {speakerMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              {liveCall.mode === 'video' ? (
                <>
                  <button
                    type="button"
                    onClick={() => setMobileCompact((c) => !c)}
                    className="lg:hidden w-9 h-9 rounded-xl flex items-center justify-center bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] cursor-pointer"
                    title={mobileCompact ? 'Expand video' : 'Minimize video'}
                  >
                    {mobileCompact ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={onToggleExpandCall}
                    className="hidden lg:inline-flex items-center gap-1.5 px-2.5 h-9 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold hover:opacity-85 cursor-pointer"
                  >
                    {expandedCall ? (
                      <>
                        <Minimize2 className="w-3.5 h-3.5" />
                        <span>Show Chat</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>Expand</span>
                      </>
                    )}
                  </button>
                </>
              ) : null}

              {isFriendChat && onAddFriendsToCall ? (
                <button
                  type="button"
                  onClick={() => setAddFriendsOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 h-9 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-semibold hover:opacity-90 cursor-pointer"
                  title="Add more friends to this call"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Add Friends</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => void handleEndOrDecline('ended')}
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">End</span>
              </button>
            </>
          )}
        </div>
      </div>

      {error ? (
        <p className="px-4 pt-2 text-xs text-red-600 dark:text-red-400">{error}</p>
      ) : null}

      {isVideoActive ? (
        <div
          className={`p-3 lg:flex-1 lg:min-h-0 lg:flex lg:items-center lg:justify-center ${
            mobileCompact ? 'max-h-40 lg:max-h-none' : ''
          }`}
        >
          <div
            className={`grid gap-2.5 w-full ${
              expandedCall
                ? 'grid-cols-1 sm:grid-cols-2 max-w-5xl'
                : mobileCompact
                ? 'grid-cols-2 lg:grid-cols-1'
                : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-1'
            }`}
          >
            {/* Remote Video Window — Click to Enlarge */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => setEnlargedTarget('remote')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setEnlargedTarget('remote');
                }
              }}
              title={`Click to enlarge ${otherName}'s video window`}
              className={`relative rounded-2xl overflow-hidden bg-neutral-950 border flex items-center justify-center cursor-pointer transition-all ${
                remoteSpeakingActive
                  ? 'border-emerald-400 ring-2 ring-emerald-400/85 shadow-[0_0_20px_rgba(16,185,129,0.34)]'
                  : 'border-[var(--nook-border)] hover:border-white/30'
              } ${
                mobileCompact
                  ? 'h-28 sm:h-32 lg:h-auto lg:aspect-video'
                  : isFriendChat
                  ? 'aspect-[4/3] sm:aspect-video min-h-[220px] sm:min-h-[260px] lg:min-h-[280px]'
                  : 'aspect-video'
              }`}
            >
              {remoteVideoOpen ? (
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full ${isFriendChat ? 'object-contain' : 'object-cover'}`}
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-white/85 px-3 text-center">
                  <div className="relative">
                    <div
                      className={`rounded-full transition-all ${
                        remoteSpeakingActive
                          ? 'ring-4 ring-emerald-400/85 shadow-[0_0_18px_rgba(16,185,129,0.55)]'
                          : ''
                      }`}
                    >
                      <Avatar
                        name={otherName}
                        themeIndex={otherThemeIndex}
                        photoDataUrl={otherPhoto}
                        size={mobileCompact ? 'sm' : 'lg'}
                      />
                    </div>
                    {remoteSpeakingActive ? (
                      <span className="absolute -bottom-1 -right-1">
                        <SpeakingMovingIcon size="md" />
                      </span>
                    ) : null}
                  </div>
                  {!mobileCompact ? (
                    <span className="text-xs text-white/75 inline-flex items-center gap-1.5">
                      {liveCall.status === 'connected' ? (
                        remoteStream ? (
                          remoteMicMuted ? (
                            <>
                              <MicOff className="w-3.5 h-3.5 text-red-400" />
                              Muted · Camera closed
                            </>
                          ) : remoteSpeakingActive ? (
                            <>
                              <SpeakingWaveBars className="text-emerald-400" />
                              <span className="text-emerald-300 font-medium">Speaking · Voice only</span>
                            </>
                          ) : (
                            <>
                              <VideoOff className="w-3.5 h-3.5 text-white/60" />
                              Camera closed · Voice only
                            </>
                          )
                        ) : (
                          'Connecting video…'
                        )
                      ) : (
                        'Calling…'
                      )}
                    </span>
                  ) : null}
                </div>
              )}

              <VideoTileStatusOverlay
                name={otherName}
                micMuted={remoteMicMuted}
                isSpeaking={remoteSpeaking}
                showVideoStatus={true}
                videoOpen={remoteVideoOpen}
                compact={mobileCompact}
              />
            </div>

            {/* Local Video Window — Click to Enlarge */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => setEnlargedTarget('local')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setEnlargedTarget('local');
                }
              }}
              title="Click to enlarge your video window"
              className={`relative rounded-2xl overflow-hidden bg-neutral-950 border flex items-center justify-center cursor-pointer transition-all ${
                localSpeakingActive
                  ? 'border-emerald-400 ring-2 ring-emerald-400/85 shadow-[0_0_20px_rgba(16,185,129,0.34)]'
                  : 'border-[var(--nook-primary)]'
              } ${
                mobileCompact
                  ? 'h-28 sm:h-32 lg:h-auto lg:aspect-video'
                  : isFriendChat
                  ? 'aspect-[4/3] sm:aspect-video min-h-[220px] sm:min-h-[260px] lg:min-h-[280px]'
                  : 'aspect-video'
              }`}
            >
              {localVideoOpen ? (
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full ${isFriendChat ? 'object-contain' : 'object-cover'} scale-x-[-1]`}
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-white/85 px-3 text-center">
                  <div className="relative">
                    <div
                      className={`rounded-full transition-all ${
                        localSpeakingActive
                          ? 'ring-4 ring-emerald-400/85 shadow-[0_0_18px_rgba(16,185,129,0.55)]'
                          : ''
                      }`}
                    >
                      <Avatar
                        name={currentName}
                        themeIndex={currentThemeIndex}
                        photoDataUrl={currentPhoto}
                        size={mobileCompact ? 'sm' : 'lg'}
                      />
                    </div>
                    {localSpeakingActive ? (
                      <span className="absolute -bottom-1 -right-1">
                        <SpeakingMovingIcon size="md" />
                      </span>
                    ) : null}
                  </div>
                  {!mobileCompact ? (
                    <span className="text-xs text-white/75 inline-flex items-center gap-1.5">
                      {micMuted ? (
                        <>
                          <MicOff className="w-3.5 h-3.5 text-red-400" />
                          Muted · Camera closed
                        </>
                      ) : localSpeakingActive ? (
                        <>
                          <SpeakingWaveBars className="text-emerald-400" />
                          <span className="text-emerald-300 font-medium">Speaking · Voice only</span>
                        </>
                      ) : (
                        <>
                          <VideoOff className="w-3.5 h-3.5 text-white/60" />
                          Camera closed · Voice only
                        </>
                      )}
                    </span>
                  ) : null}
                </div>
              )}

              <VideoTileStatusOverlay
                name="You"
                micMuted={micMuted}
                isSpeaking={localSpeaking}
                showVideoStatus={true}
                videoOpen={localVideoOpen}
                compact={mobileCompact}
              />
            </div>
          </div>
        </div>
      ) : (
        /* 1-to-1 Voice Calling Window showing who is speaking (with moving icon) & mic muted/unmuted */
        <div className="px-3 sm:px-4 py-3 grid grid-cols-2 gap-2.5">
          {/* Remote Participant Voice Card */}
          <div
            className={`relative rounded-2xl p-3 bg-[var(--nook-surface-muted)] border flex items-center gap-2.5 transition-all ${
              remoteSpeakingActive
                ? 'border-emerald-500 ring-2 ring-emerald-500/40 bg-emerald-500/5'
                : 'border-[var(--nook-border)]'
            }`}
          >
            <div className="relative shrink-0">
              <div
                className={`rounded-full transition-all ${
                  remoteSpeakingActive
                    ? 'ring-2 ring-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.55)]'
                    : ''
                }`}
              >
                <Avatar name={otherName} themeIndex={otherThemeIndex} photoDataUrl={otherPhoto} size="sm" />
              </div>
              {remoteSpeakingActive ? (
                <span className="absolute -bottom-1 -right-1">
                  <SpeakingMovingIcon size="sm" />
                </span>
              ) : null}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold truncate">{otherName}</p>
              <p className="text-[11px] flex items-center gap-1 mt-0.5 truncate">
                {liveCall.status !== 'connected' ? (
                  <span className="text-[var(--nook-text-muted)]">
                    {isCaller ? 'Ringing…' : 'Incoming…'}
                  </span>
                ) : remoteMicMuted ? (
                  <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-semibold">
                    <MicOff className="w-3 h-3 shrink-0" />
                    Muted
                  </span>
                ) : remoteSpeakingActive ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                    <SpeakingWaveBars />
                    Speaking
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[var(--nook-text-muted)]">
                    <Mic className="w-3 h-3 text-emerald-500 shrink-0" />
                    Mic On
                  </span>
                )}
              </p>
            </div>
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                remoteMicMuted
                  ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                  : remoteSpeakingActive
                  ? 'bg-emerald-500 text-white'
                  : 'bg-[var(--nook-surface)] text-emerald-600 dark:text-emerald-400 border border-[var(--nook-border)]'
              }`}
              title={remoteMicMuted ? `${otherName}'s mic is muted` : `${otherName}'s mic is on`}
            >
              {remoteMicMuted ? (
                <MicOff className="w-3.5 h-3.5" />
              ) : (
                <Mic className={`w-3.5 h-3.5 ${remoteSpeakingActive ? 'animate-speak-icon' : ''}`} />
              )}
            </span>
          </div>

          {/* Local Participant Voice Card */}
          <div
            className={`relative rounded-2xl p-3 bg-[var(--nook-surface-muted)] border flex items-center gap-2.5 transition-all ${
              localSpeakingActive
                ? 'border-emerald-500 ring-2 ring-emerald-500/40 bg-emerald-500/5'
                : 'border-[var(--nook-border)]'
            }`}
          >
            <div className="relative shrink-0">
              <div
                className={`rounded-full transition-all ${
                  localSpeakingActive
                    ? 'ring-2 ring-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.55)]'
                    : ''
                }`}
              >
                <Avatar name={currentName} themeIndex={currentThemeIndex} photoDataUrl={currentPhoto} size="sm" />
              </div>
              {localSpeakingActive ? (
                <span className="absolute -bottom-1 -right-1">
                  <SpeakingMovingIcon size="sm" />
                </span>
              ) : null}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold truncate">You</p>
              <p className="text-[11px] flex items-center gap-1 mt-0.5 truncate">
                {micMuted ? (
                  <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-semibold">
                    <MicOff className="w-3 h-3 shrink-0" />
                    Muted
                  </span>
                ) : localSpeakingActive ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                    <SpeakingWaveBars />
                    Speaking
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[var(--nook-text-muted)]">
                    <Mic className="w-3 h-3 text-emerald-500 shrink-0" />
                    Mic On
                  </span>
                )}
              </p>
            </div>
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                micMuted
                  ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                  : localSpeakingActive
                  ? 'bg-emerald-500 text-white'
                  : 'bg-[var(--nook-surface)] text-emerald-600 dark:text-emerald-400 border border-[var(--nook-border)]'
              }`}
              title={micMuted ? 'Your mic is muted' : 'Your mic is on'}
            >
              {micMuted ? (
                <MicOff className="w-3.5 h-3.5" />
              ) : (
                <Mic className={`w-3.5 h-3.5 ${localSpeakingActive ? 'animate-speak-icon' : ''}`} />
              )}
            </span>
          </div>
        </div>
      )}

      {/* Click-to-Enlarge Fullscreen Spotlight Modal for 1-to-1 Video */}
      {enlargedTarget && isVideoActive ? (
        <div className="fixed inset-0 z-50 bg-neutral-950/95 backdrop-blur-sm flex flex-col text-white">
          <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-white/10 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
              <span className="font-display font-bold text-sm sm:text-base truncate">
                {enlargedTarget === 'remote' ? otherName : 'You'}
              </span>
              {(enlargedTarget === 'remote' ? remoteSpeakingActive : localSpeakingActive) ? (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-600/90 text-xs font-semibold text-white">
                  <SpeakingMovingIcon size="sm" />
                  <SpeakingWaveBars />
                  Speaking
                </span>
              ) : null}
              <span
                className={`inline-flex items-center gap-1 text-xs font-medium ${
                  (enlargedTarget === 'remote' ? remoteMicMuted : micMuted)
                    ? 'text-red-300'
                    : 'text-emerald-300'
                }`}
              >
                {(enlargedTarget === 'remote' ? remoteMicMuted : micMuted) ? (
                  <>
                    <MicOff className="w-3.5 h-3.5" />
                    Muted
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" />
                    Mic On
                  </>
                )}
              </span>
              <span
                className={`inline-flex items-center gap-1 text-xs font-medium ${
                  (enlargedTarget === 'remote' ? remoteVideoOpen : localVideoOpen)
                    ? 'text-sky-300'
                    : 'text-red-300'
                }`}
              >
                {(enlargedTarget === 'remote' ? remoteVideoOpen : localVideoOpen) ? (
                  <>
                    <Video className="w-3.5 h-3.5" />
                    Video Open
                  </>
                ) : (
                  <>
                    <VideoOff className="w-3.5 h-3.5" />
                    Video Closed
                  </>
                )}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setEnlargedTarget(null)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-bold cursor-pointer shrink-0"
              title="Close big view"
              aria-label="Close big view"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </div>

          <div
            className="flex-1 min-h-0 p-3 sm:p-6 flex items-center justify-center"
            onClick={() => setEnlargedTarget(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`relative w-full h-full max-w-6xl rounded-3xl overflow-hidden bg-black border flex items-center justify-center ${
                (enlargedTarget === 'remote' ? remoteSpeakingActive : localSpeakingActive)
                  ? 'border-emerald-400 ring-2 ring-emerald-400/85'
                  : 'border-white/15'
              }`}
            >
              {enlargedTarget === 'remote' ? (
                remoteStream && remoteVideoOpen ? (
                  <DirectStreamVideo stream={remoteStream} mirrored={false} />
                ) : (
                  <div className="flex flex-col items-center gap-3 text-white/85 px-4 text-center">
                    <div className="relative">
                      <div
                        className={`rounded-full transition-all ${
                          remoteSpeakingActive
                            ? 'ring-4 ring-emerald-400 shadow-[0_0_24px_rgba(16,185,129,0.55)]'
                            : ''
                        }`}
                      >
                        <Avatar
                          name={otherName}
                          themeIndex={otherThemeIndex}
                          photoDataUrl={otherPhoto}
                          size="xl"
                        />
                      </div>
                      {remoteSpeakingActive ? (
                        <span className="absolute -bottom-1 -right-1">
                          <SpeakingMovingIcon size="md" />
                        </span>
                      ) : null}
                    </div>
                    <p className="text-sm font-semibold">
                      {remoteMicMuted ? 'Microphone muted' : 'Camera closed · Voice only'}
                    </p>
                  </div>
                )
              ) : localStream && localVideoOpen ? (
                <DirectStreamVideo stream={localStream} mirrored={true} />
              ) : (
                <div className="flex flex-col items-center gap-3 text-white/85 px-4 text-center">
                  <div className="relative">
                    <div
                      className={`rounded-full transition-all ${
                        localSpeakingActive
                          ? 'ring-4 ring-emerald-400 shadow-[0_0_24px_rgba(16,185,129,0.55)]'
                          : ''
                      }`}
                    >
                      <Avatar
                        name={currentName}
                        themeIndex={currentThemeIndex}
                        photoDataUrl={currentPhoto}
                        size="xl"
                      />
                    </div>
                    {localSpeakingActive ? (
                      <span className="absolute -bottom-1 -right-1">
                        <SpeakingMovingIcon size="md" />
                      </span>
                    ) : null}
                  </div>
                  <p className="text-sm font-semibold">
                    {micMuted ? 'Microphone muted' : 'Camera closed · Voice only'}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => setEnlargedTarget(null)}
                className="absolute inset-0 cursor-zoom-out"
                aria-label="Click to minimize video window"
                title="Click to minimize"
              />

              <VideoTileStatusOverlay
                name={enlargedTarget === 'remote' ? otherName : 'You'}
                micMuted={enlargedTarget === 'remote' ? remoteMicMuted : micMuted}
                isSpeaking={enlargedTarget === 'remote' ? remoteSpeaking : localSpeaking}
                showVideoStatus={true}
                videoOpen={enlargedTarget === 'remote' ? remoteVideoOpen : localVideoOpen}
                enlarged={true}
              />
            </div>
          </div>

          <div className="px-4 py-3 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEnlargedTarget('remote')}
                className={`px-3 h-9 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border cursor-pointer ${
                  enlargedTarget === 'remote'
                    ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] border-transparent'
                    : 'bg-white/10 text-white border-white/15 hover:bg-white/20'
                }`}
              >
                {remoteSpeakingActive ? (
                  <SpeakingWaveBars className="text-emerald-300" />
                ) : remoteMicMuted ? (
                  <MicOff className="w-3.5 h-3.5 text-red-300" />
                ) : (
                  <Mic className="w-3.5 h-3.5 text-emerald-300" />
                )}
                <span className="truncate max-w-[120px]">{otherName}</span>
              </button>
              <button
                type="button"
                onClick={() => setEnlargedTarget('local')}
                className={`px-3 h-9 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border cursor-pointer ${
                  enlargedTarget === 'local'
                    ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] border-transparent'
                    : 'bg-white/10 text-white border-white/15 hover:bg-white/20'
                }`}
              >
                {localSpeakingActive ? (
                  <SpeakingWaveBars className="text-emerald-300" />
                ) : micMuted ? (
                  <MicOff className="w-3.5 h-3.5 text-red-300" />
                ) : (
                  <Mic className="w-3.5 h-3.5 text-emerald-300" />
                )}
                <span>You</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMic}
                className={`h-10 px-3.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold border cursor-pointer ${
                  micMuted
                    ? 'bg-red-600 border-red-500 text-white'
                    : 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                }`}
              >
                {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>{micMuted ? 'Unmute' : 'Mute'}</span>
              </button>
              <button
                type="button"
                onClick={toggleCam}
                className={`h-10 px-3.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold border cursor-pointer ${
                  camOff
                    ? 'bg-red-600 border-red-500 text-white'
                    : 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                }`}
              >
                {camOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                <span>{camOff ? 'Open Video' : 'Close Video'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSpeakerMuted((m) => !m)}
                className={`w-10 h-10 rounded-xl inline-flex items-center justify-center border cursor-pointer ${
                  speakerMuted
                    ? 'bg-red-600 border-red-500 text-white'
                    : 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                }`}
                title={speakerMuted ? 'Unmute call sound' : 'Mute call sound'}
              >
                {speakerMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              {isFriendChat && onAddFriendsToCall ? (
                <button
                  type="button"
                  onClick={() => setAddFriendsOpen(true)}
                  className="h-10 px-3.5 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Add Friends</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  setEnlargedTarget(null);
                  void handleEndOrDecline('ended');
                }}
                className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <PhoneOff className="w-4 h-4" />
                <span>End</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {isFriendChat && onAddFriendsToCall ? (
        <AddFriendsToCallModal
          open={addFriendsOpen}
          friends={friends}
          existingUids={[currentUid, otherUid]}
          busy={invitingFriends}
          onClose={() => setAddFriendsOpen(false)}
          onInvite={async (friendUids) => {
            if (friendUids.length === 0) return;
            setInvitingFriends(true);
            try {
              upgradedRef.current = true;
              const keepVideoOn = !camOffRef.current;
              await onAddFriendsToCall(friendUids, liveCall.mode, keepVideoOn, call.id);
              cleanup();
              setAddFriendsOpen(false);
            } catch {
              upgradedRef.current = false;
              setError('Could not add friends to the call right now.');
            } finally {
              setInvitingFriends(false);
            }
          }}
        />
      ) : null}
    </section>
  );
};

/* ============================
 * 1-to-1 Direct Chat View
 * ============================ */
interface DirectChatViewProps {
  chat: DirectChat;
  profile: PublicProfile;
  otherProfile?: PublicProfile | null;
  messages: ChatMessage[];
  activeCall: DirectCall | null;
  friends?: FriendSummary[];
  isFriendChat?: boolean;
  onAddFriendsToCall?: (
    friendUids: string[],
    mode: 'audio' | 'video',
    keepVideoOn: boolean,
    directCallId: string
  ) => Promise<void>;
  onUpgradeToFriendCall?: (conferenceId: string, keepVideoOn: boolean) => void;
  autoAnswerCall?: { callId: string; withVideo: boolean } | null;
  onAutoAnswerHandled?: () => void;
  blockedUids: Set<string>;
  customStickers: CustomSticker[];
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  onBackToRooms: () => void;
  backgroundRoom?: {
    id: string;
    name: string;
    unreadCount: number;
    inVideoStage: boolean;
  } | null;
  onReturnToBackgroundRoom?: () => void;
  onLeaveBackgroundRoom?: () => void;
  onSelectPerson: (person: {
    uid: string;
    guestName: string;
    themeIndex: number;
    photoDataUrl?: string;
    isRegistered: boolean;
  }) => void;
  onBlockUser: (person: { uid: string; guestName: string }) => void;
  onStartCall: (mode: 'audio' | 'video') => void;
  onClearCall: () => void;
  onSendMessage: (payload: {
    type: MessageType;
    text?: string;
    mediaUrl?: string;
    mediaDurationSec?: number;
    gifId?: string;
    sticker?: StickerPayload;
    replyTo?: ReplyPayload;
  }) => Promise<void>;
  onToggleReaction: (message: ChatMessage, emoji: string) => Promise<void>;
  onDeleteMessage: (message: ChatMessage) => Promise<void>;
  onCreateCustomSticker: (data: {
    kind: StickerKind;
    shape: StickerShape;
    label: string;
    colorHex: string;
    imageDataUrl?: string;
  }) => Promise<void>;
  onDeleteCustomSticker: (id: string) => Promise<void>;
}

export const DirectChatView: React.FC<DirectChatViewProps> = ({
  chat,
  profile,
  otherProfile,
  messages,
  activeCall,
  friends = [],
  isFriendChat = false,
  onAddFriendsToCall,
  onUpgradeToFriendCall,
  autoAnswerCall,
  onAutoAnswerHandled,
  blockedUids,
  customStickers,
  sidebarCollapsed,
  onToggleSidebar,
  onBackToRooms,
  backgroundRoom,
  onReturnToBackgroundRoom,
  onLeaveBackgroundRoom,
  onSelectPerson,
  onBlockUser,
  onStartCall,
  onClearCall,
  onSendMessage,
  onToggleReaction,
  onDeleteMessage,
  onCreateCustomSticker,
  onDeleteCustomSticker,
}) => {
  const [expandedCall, setExpandedCall] = useState(false);
  const isReq = chat.requesterUid === profile.uid;
  const other = {
    uid: isReq ? chat.recipientUid : chat.requesterUid,
    guestName: otherProfile?.guestName || (isReq ? chat.recipientName : chat.requesterName),
    themeIndex: otherProfile?.themeIndex ?? (isReq ? chat.recipientThemeIndex : chat.requesterThemeIndex),
    photoDataUrl: otherProfile?.photoDataUrl ?? (isReq ? chat.recipientPhoto : chat.requesterPhoto),
    isRegistered: Boolean(otherProfile?.isRegistered),
    isOnline: Boolean(otherProfile?.isOnline),
  };

  const openOtherProfile = () =>
    onSelectPerson({
      uid: other.uid,
      guestName: other.guestName,
      themeIndex: other.themeIndex,
      photoDataUrl: other.photoDataUrl,
      isRegistered: other.isRegistered,
    });

  const isVideoCall = activeCall?.mode === 'video';

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 bg-[var(--nook-bg)]">
      {/* Running Background Group Bar (lets user jump back into their active room in one tap) */}
      {backgroundRoom && onReturnToBackgroundRoom ? (
        <div className="border-b border-emerald-500/25 bg-emerald-500/10 px-2.5 sm:px-5 py-1.5 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onReturnToBackgroundRoom}
            className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
            title={`Return to ${backgroundRoom.name}`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-200 truncate group-hover:underline">
              Group active: {backgroundRoom.name}
            </span>
            {backgroundRoom.inVideoStage ? (
              <span className="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold shrink-0">
                In Call
              </span>
            ) : null}
            {backgroundRoom.unreadCount > 0 ? (
              <span className="px-1.5 py-0.5 rounded-full bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-[10px] font-bold shrink-0">
                {backgroundRoom.unreadCount} new
              </span>
            ) : null}
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onReturnToBackgroundRoom}
              className="px-2.5 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3 h-3" />
              Return to Group
            </button>
            {onLeaveBackgroundRoom ? (
              <button
                type="button"
                onClick={onLeaveBackgroundRoom}
                className="px-2 py-1 rounded-full border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                title={`Leave ${backgroundRoom.name}`}
              >
                <LogOut className="w-3 h-3" />
                <span className="hidden sm:inline">Leave</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Sleek Responsive WhatsApp-Style Header */}
      <div className="border-b border-[var(--nook-border)] bg-[var(--nook-surface)] px-2.5 sm:px-5 py-2 sm:py-2.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onToggleSidebar}
            className="hidden lg:inline-flex w-9 h-9 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] items-center justify-center hover:opacity-85 cursor-pointer shrink-0"
            title={sidebarCollapsed ? 'Show rooms sidebar' : 'Expand chat window'}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={
              backgroundRoom && onReturnToBackgroundRoom
                ? onReturnToBackgroundRoom
                : onBackToRooms
            }
            className="w-8 h-8 sm:w-9 sm:h-9 lg:w-auto lg:px-2.5 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold inline-flex items-center justify-center gap-1 hover:opacity-85 cursor-pointer shrink-0"
            title={
              backgroundRoom && onReturnToBackgroundRoom
                ? `Back to ${backgroundRoom.name}`
                : 'Back to Rooms'
            }
          >
            <ArrowLeft className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
            <span className="hidden lg:inline">
              {backgroundRoom && onReturnToBackgroundRoom ? 'Back to Group' : 'Rooms'}
            </span>
          </button>

          <button
            type="button"
            onClick={openOtherProfile}
            className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 text-left cursor-pointer group focus:outline-none"
            title={`View ${other.guestName}'s profile`}
            aria-label={`View ${other.guestName}'s profile`}
          >
            <div className="relative rounded-full shrink-0">
              <Avatar
                name={other.guestName}
                themeIndex={other.themeIndex}
                photoDataUrl={other.photoDataUrl}
                size="sm"
              />
              {other.isOnline ? (
                <span
                  className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-[var(--nook-surface)]"
                  title="Online"
                />
              ) : null}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2 className="font-display font-bold text-sm sm:text-base truncate leading-tight group-hover:underline">
                  {other.guestName}
                </h2>
                <span className="hidden sm:inline-flex items-center gap-1 text-xs text-[var(--nook-primary)] shrink-0">
                  <Lock className="w-3 h-3" />
                  Private
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-[var(--nook-text-muted)] flex items-center gap-1 truncate">
                {other.isOnline ? (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">Online</span>
                    <span>·</span>
                  </>
                ) : null}
                <Clock className="w-3 h-3 shrink-0" />
                24h auto-delete
              </p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            disabled={Boolean(activeCall)}
            onClick={() => onStartCall('audio')}
            className="w-8 h-8 sm:w-auto sm:h-9 sm:px-3 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-85 disabled:opacity-50 cursor-pointer"
            title="Voice Call"
            aria-label="Voice Call"
          >
            <Phone className="w-4 h-4 text-[var(--nook-primary)]" />
            <span className="hidden sm:inline">Voice</span>
          </button>
          <button
            type="button"
            disabled={Boolean(activeCall)}
            onClick={() => onStartCall('video')}
            className="w-8 h-8 sm:w-auto sm:h-9 sm:px-3 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-85 disabled:opacity-50 cursor-pointer"
            title="Video Call"
            aria-label="Video Call"
          >
            <Video className="w-4 h-4 text-[var(--nook-primary)]" />
            <span className="hidden sm:inline">Video</span>
          </button>
          <button
            type="button"
            onClick={() => onBlockUser({ uid: other.uid, guestName: other.guestName })}
            className="w-8 h-8 sm:w-auto sm:h-9 sm:px-3 rounded-xl bg-red-500/10 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center justify-center gap-1 hover:bg-red-500/15 cursor-pointer"
            title="Block User"
            aria-label="Block User"
          >
            <Ban className="w-4 h-4" />
            <span className="hidden sm:inline">Block</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace: Side-by-Side on Desktop during Video Call */}
      <div
        className={`flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden ${
          isVideoCall ? 'lg:flex-row' : ''
        }`}
      >
        {activeCall ? (
          <DirectCallPanel
            key={activeCall.id}
            chatId={chat.id}
            call={activeCall}
            currentUid={profile.uid}
            currentName={profile.guestName}
            currentThemeIndex={profile.themeIndex}
            currentPhoto={profile.photoDataUrl}
            otherUid={other.uid}
            otherName={other.guestName}
            otherThemeIndex={other.themeIndex}
            otherPhoto={other.photoDataUrl}
            isFriendChat={isFriendChat}
            friends={friends}
            onAddFriendsToCall={onAddFriendsToCall}
            onUpgradeToFriendCall={onUpgradeToFriendCall}
            autoAnswer={autoAnswerCall}
            onAutoAnswerHandled={onAutoAnswerHandled}
            expandedCall={expandedCall}
            onToggleExpandCall={() => setExpandedCall((v) => !v)}
            onCallEnded={() => {
              setExpandedCall(false);
              onClearCall();
            }}
          />
        ) : null}

        <div
          className={`flex-1 flex flex-col min-h-0 min-w-0 ${
            isVideoCall && expandedCall ? 'lg:hidden' : ''
          }`}
        >
          <MessageStream
            key={chat.id}
            messages={messages}
            currentUid={profile.uid}
            currentUserIsRegistered={profile.isRegistered}
            isRoomMode={false}
            isGlobalAdmin={false}
            blockedUids={blockedUids}
            customStickers={customStickers}
            onSendMessage={onSendMessage}
            onToggleReaction={onToggleReaction}
            onDeleteMessage={onDeleteMessage}
            onSelectPerson={onSelectPerson}
            onCreateCustomSticker={onCreateCustomSticker}
            onDeleteCustomSticker={onDeleteCustomSticker}
          />
        </div>
      </div>
    </div>
  );
};
