import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Camera,
  Check,
  CheckCheck,
  CornerUpLeft,
  Flag,
  ImagePlus,
  MessageSquarePlus,
  MoreHorizontal,
  Play,
  Send,
  Shield,
  Smile,
  Trash2,
  UserPlus,
  Video,
  VolumeX,
  X,
} from 'lucide-react';
import { BUILTIN_GIFS } from '../constants/rooms';
import { GLOBAL_ADMIN_EMAIL, QUICK_REACTIONS } from '../constants/themes';
import {
  ChatMessage,
  CustomSticker,
  MessageType,
  ReplyPayload,
  RoomMute,
  StickerKind,
  StickerPayload,
  StickerShape,
} from '../types/nook';
import { compressImageFile, fileToBoundedVideoDataUrl } from '../utils/media';
import { formatRemainingTime } from '../utils/names';
import { Avatar } from './Avatar';
import { CameraCaptureModal } from './CameraCaptureModal';
import { ImageLightboxModal, VideoPlayerModal } from './MessageModals';
import { StickerGraphic, StickersGifsModal } from './StickersGifsModal';

interface MessageStreamProps {
  messages: ChatMessage[];
  currentUid: string;
  currentUserIsRegistered: boolean;
  isRoomMode: boolean;
  roomHostUid?: string;
  isGlobalAdmin: boolean;
  blockedUids: Set<string>;
  searchQuery?: string;
  icebreakers?: [string, string, string];
  activeMute?: RoomMute | null;
  customStickers: CustomSticker[];
  onSendMessage: (payload: {
    type: MessageType;
    text?: string;
    mediaUrl?: string;
    mediaDurationSec?: number;
    gifId?: string;
    sticker?: StickerPayload;
    replyTo?: ReplyPayload;
  }) => Promise<void>;
  onTypingChange?: (isTyping: boolean) => void;
  onToggleReaction: (message: ChatMessage, emoji: string) => Promise<void>;
  onDeleteMessage: (message: ChatMessage) => Promise<void>;
  onSelectPerson?: (person: {
    uid: string;
    guestName: string;
    themeIndex: number;
    photoDataUrl?: string;
    isRegistered: boolean;
  }) => void;
  onRequestDirectChat?: (person: {
    uid: string;
    guestName: string;
    themeIndex: number;
    photoDataUrl?: string;
  }) => Promise<void>;
  onFriendAction?: (person: {
    uid: string;
    guestName: string;
    themeIndex: number;
    photoDataUrl?: string;
    isRegistered: boolean;
  }) => Promise<void>;
  onUpgradeGoogle?: () => void;
  onReportMessage?: (message: ChatMessage) => void;
  onBlockUser?: (person: { uid: string; guestName: string }) => void;
  onMuteUser?: (person: { uid: string; guestName: string }) => void;
  onCreateCustomSticker: (data: {
    kind: StickerKind;
    shape: StickerShape;
    label: string;
    colorHex: string;
    imageDataUrl?: string;
  }) => Promise<void>;
  onDeleteCustomSticker: (id: string) => Promise<void>;
}

function formatDayLabel(date: Date): string {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfMsg = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfMsg) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function highlightText(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((part, idx) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark key={idx} className="bg-amber-300/70 text-neutral-900 rounded px-0.5">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

export const MessageStream: React.FC<MessageStreamProps> = ({
  messages,
  currentUid,
  currentUserIsRegistered,
  isRoomMode,
  roomHostUid,
  isGlobalAdmin,
  blockedUids,
  searchQuery = '',
  icebreakers,
  activeMute,
  customStickers,
  onSendMessage,
  onTypingChange,
  onToggleReaction,
  onDeleteMessage,
  onSelectPerson,
  onRequestDirectChat,
  onFriendAction,
  onUpgradeGoogle,
  onReportMessage,
  onBlockUser,
  onMuteUser,
  onCreateCustomSticker,
  onDeleteCustomSticker,
}) => {
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ReplyPayload | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  const [stickersOpen, setStickersOpen] = useState(false);
  const [cameraMode, setCameraMode] = useState<'photo' | 'video' | null>(null);
  const [videoModal, setVideoModal] = useState<{ url: string; senderName: string } | null>(null);
  const [imageModal, setImageModal] = useState<{
    url: string;
    senderName: string;
    caption?: string;
  } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const openMenuRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  const canModerate = isGlobalAdmin || (Boolean(roomHostUid) && roomHostUid === currentUid);

  // Live countdown tick when muted
  useEffect(() => {
    if (!activeMute) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeMute]);

  const muteUntilMs = activeMute?.mutedUntil?.toMillis ? activeMute.mutedUntil.toMillis() : 0;
  const isCurrentlyMuted = Boolean(activeMute && muteUntilMs > nowMs);

  const visibleMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return messages.filter((msg) => {
      if (blockedUids.has(msg.senderUid)) return false;
      if (msg.expiresAt && msg.expiresAt.toMillis() < nowMs) return false;
      if (!q) return true;
      const inText = (msg.text || '').toLowerCase().includes(q);
      const inSender = msg.senderName.toLowerCase().includes(q);
      const inSticker = (msg.sticker?.label || '').toLowerCase().includes(q);
      return inText || inSender || inSticker;
    });
  }, [messages, blockedUids, searchQuery, nowMs]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [visibleMessages.length, searchQuery]);

  // Keep opened message actions popover visible below the message and dismiss on Escape or outside click
  useEffect(() => {
    if (!openMenuId) return;
    const rafId = window.requestAnimationFrame(() => {
      openMenuRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (openMenuRef.current?.contains(target)) return;
      if (target?.closest('[data-message-menu-trigger="true"]')) return;
      setOpenMenuId(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleMouseDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [openMenuId]);

  const triggerTyping = (val: string) => {
    if (!onTypingChange) return;
    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    if (val.trim().length > 0) {
      onTypingChange(true);
      typingTimeoutRef.current = window.setTimeout(() => {
        onTypingChange(false);
      }, 2400);
    } else {
      onTypingChange(false);
    }
  };

  const handleSendText = async (overrideText?: string) => {
    const content = (overrideText !== undefined ? overrideText : draft).trim();
    if (!content || content.length > 500 || isCurrentlyMuted) return;
    setComposerError(null);
    setSending(true);
    try {
      await onSendMessage({
        type: 'text',
        text: content,
        replyTo: replyTo || undefined,
      });
      if (overrideText === undefined) setDraft('');
      setReplyTo(null);
      if (onTypingChange) onTypingChange(false);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isCurrentlyMuted) return;
    setComposerError(null);
    setSending(true);
    try {
      const compressed = await compressImageFile(file, 720, 0.78, 350000);
      await onSendMessage({
        type: 'photo',
        mediaUrl: compressed,
        replyTo: replyTo || undefined,
      });
      setReplyTo(null);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Failed to upload photo.');
    } finally {
      setSending(false);
    }
  };

  const handleVideoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isCurrentlyMuted) return;
    setComposerError(null);
    setSending(true);
    try {
      const { dataUrl, durationSec } = await fileToBoundedVideoDataUrl(file);
      await onSendMessage({
        type: 'video',
        mediaUrl: dataUrl,
        mediaDurationSec: durationSec,
        replyTo: replyTo || undefined,
      });
      setReplyTo(null);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Failed to send video clip.');
    } finally {
      setSending(false);
    }
  };

  const renderMessageContent = (msg: ChatMessage, isSelf: boolean) => {
    if (msg.type === 'photo' && msg.mediaUrl) {
      return (
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() =>
              setImageModal({
                url: msg.mediaUrl!,
                senderName: msg.senderName,
                caption: msg.text,
              })
            }
            className="block rounded-2xl overflow-hidden border border-black/10 cursor-zoom-in group"
            title="Click to view full size"
          >
            <img
              src={msg.mediaUrl}
              alt="Shared photo"
              referrerPolicy="no-referrer"
              className="w-full max-w-[280px] sm:max-w-[400px] lg:max-w-[440px] max-h-[360px] object-cover group-hover:opacity-95 transition-opacity"
            />
          </button>
          {msg.text ? <p className="text-[15px] leading-relaxed">{highlightText(msg.text, searchQuery)}</p> : null}
        </div>
      );
    }

    if (msg.type === 'video' && msg.mediaUrl) {
      return (
        <button
          type="button"
          onClick={() => setVideoModal({ url: msg.mediaUrl!, senderName: msg.senderName })}
          className="relative group rounded-2xl overflow-hidden w-[250px] sm:w-[340px] lg:w-[380px] aspect-video bg-black flex items-center justify-center border border-black/15 cursor-pointer"
        >
          <video src={msg.mediaUrl} className="w-full h-full object-cover opacity-80" muted playsInline />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-12 h-12 rounded-full bg-white/90 text-neutral-900 flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
              <Play className="w-5 h-5 fill-current ml-0.5" />
            </div>
          </div>
          <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/70 text-white text-[11px] font-mono-tabular font-semibold">
            {msg.mediaDurationSec || 5}s video
          </span>
        </button>
      );
    }

    if (msg.type === 'gif' && msg.gifId) {
      const gif = BUILTIN_GIFS.find((g) => g.id === msg.gifId) || BUILTIN_GIFS[0];
      return (
        <div
          className="rounded-2xl p-4 w-[180px] text-white shadow-xs"
          style={{ background: `linear-gradient(135deg, ${gif.bgFrom}, ${gif.bgTo})` }}
        >
          <div className="flex items-center justify-between mb-2">
            <span
              className={`text-3xl inline-block ${
                gif.animation === 'wave'
                  ? 'animate-gif-wave'
                  : gif.animation === 'float'
                  ? 'animate-gif-float'
                  : 'animate-pulse'
              }`}
            >
              {gif.emoji}
            </span>
            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-black/25">GIF</span>
          </div>
          <p className="font-display font-bold text-sm">{gif.caption}</p>
        </div>
      );
    }

    if (msg.type === 'sticker' && msg.sticker) {
      return <StickerGraphic sticker={msg.sticker} />;
    }

    return (
      <p
        className={`text-[15px] leading-relaxed whitespace-pre-wrap break-words ${
          isSelf ? 'text-[var(--nook-primary-fg)]' : 'text-[var(--nook-text)]'
        }`}
      >
        {highlightText(msg.text || '', searchQuery)}
      </p>
    );
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0">
      {/* Scrollable Stream */}
      <div
        className="flex-1 overflow-y-auto nook-scroll px-3 sm:px-6 lg:px-8 py-4 sm:py-5"
        onClick={() => {
          if (openMenuId) setOpenMenuId(null);
        }}
      >
        <div className="max-w-5xl mx-auto w-full min-h-full flex flex-col justify-end space-y-2.5">
        {visibleMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto py-10 space-y-4">
            <div className="space-y-1">
              <p className="font-display font-bold text-base">
                {searchQuery.trim() ? 'No matching messages found' : 'Break the ice'}
              </p>
              <p className="text-xs text-[var(--nook-text-muted)]">
                {searchQuery.trim()
                  ? `Nothing matched "${searchQuery}".`
                  : 'Messages in this space disappear automatically after 24 hours.'}
              </p>
            </div>
            {!searchQuery.trim() && icebreakers && !isCurrentlyMuted ? (
              <div className="flex flex-col gap-2 w-full">
                {icebreakers.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void handleSendText(prompt)}
                    className="px-4 py-2.5 rounded-2xl bg-[var(--nook-surface)] border border-[var(--nook-border)] text-xs font-medium text-left hover:bg-[var(--nook-surface-muted)] transition-colors cursor-pointer"
                  >
                    “{prompt}”
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          visibleMessages.map((msg, idx) => {
            const isSelf = msg.senderUid === currentUid;
            const prev = visibleMessages[idx - 1];
            const msgDate = msg.createdAt?.toDate ? msg.createdAt.toDate() : new Date();
            const prevDate = prev?.createdAt?.toDate ? prev.createdAt.toDate() : null;
            const dayLabel = formatDayLabel(msgDate);
            const prevDayLabel = prevDate ? formatDayLabel(prevDate) : null;
            const showDaySep = dayLabel !== prevDayLabel;
            const sameSenderAsPrev =
              !showDaySep &&
              prev &&
              prev.senderUid === msg.senderUid &&
              msgDate.getTime() - (prevDate?.getTime() || 0) < 180000;

            const seenNames = Object.entries(msg.seenBy || {})
              .filter(([uid]) => uid !== currentUid && !blockedUids.has(uid))
              .map(([, name]) => name);

            const reactionEntries = Object.entries(msg.reactions || {}).filter(
              ([, uids]) => Array.isArray(uids) && uids.length > 0
            );

            const menuOpen = openMenuId === msg.id;

            return (
              <React.Fragment key={msg.id}>
                {showDaySep ? (
                  <div className="flex justify-center py-2">
                    <span className="px-3 py-1 rounded-full bg-[var(--nook-surface)] border border-[var(--nook-border)] text-[11px] font-medium text-[var(--nook-text-muted)]">
                      {dayLabel}
                    </span>
                  </div>
                ) : null}

                <div className={`flex gap-2.5 ${isSelf ? 'justify-end' : 'justify-start'} group`}>
                  {!isSelf ? (
                    <div className="w-8 shrink-0">
                      {!sameSenderAsPrev ? (
                        <button
                          type="button"
                          onClick={() =>
                            onSelectPerson?.({
                              uid: msg.senderUid,
                              guestName: msg.senderName,
                              themeIndex: msg.senderThemeIndex,
                              photoDataUrl: msg.senderPhoto,
                              isRegistered: msg.senderIsRegistered,
                            })
                          }
                          className="cursor-pointer rounded-full"
                          title={`View ${msg.senderName}`}
                        >
                          <Avatar
                            name={msg.senderName}
                            themeIndex={msg.senderThemeIndex}
                            photoDataUrl={msg.senderPhoto}
                            size="sm"
                          />
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  <div className={`max-w-[86%] sm:max-w-[74%] lg:max-w-[68%] flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}>
                    {!sameSenderAsPrev && !isSelf ? (
                      <div className="flex items-center gap-1.5 mb-1 px-1 flex-wrap">
                        <button
                          type="button"
                          onClick={() =>
                            onSelectPerson?.({
                              uid: msg.senderUid,
                              guestName: msg.senderName,
                              themeIndex: msg.senderThemeIndex,
                              photoDataUrl: msg.senderPhoto,
                              isRegistered: msg.senderIsRegistered,
                            })
                          }
                          className="text-xs font-bold hover:underline cursor-pointer"
                        >
                          {msg.senderName}
                        </button>
                        {msg.senderIsHost ? (
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 inline-flex items-center gap-0.5">
                            <Shield className="w-2.5 h-2.5" />
                            Host
                          </span>
                        ) : null}
                        {msg.senderIsRegistered ? (
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-[var(--nook-primary-soft)] text-[var(--nook-primary)]">
                            Registered
                          </span>
                        ) : null}
                      </div>
                    ) : null}

                    <div className={`relative flex items-end gap-1.5 ${menuOpen ? 'z-40' : ''}`}>
                      {isSelf ? (
                        <button
                          type="button"
                          data-message-menu-trigger="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuId(menuOpen ? null : msg.id);
                          }}
                          className={`w-7 h-7 rounded-full flex items-center justify-center transition-opacity cursor-pointer ${
                            menuOpen
                              ? 'opacity-100 bg-[var(--nook-surface-muted)] text-[var(--nook-text)]'
                              : 'text-[var(--nook-text-muted)] hover:bg-[var(--nook-surface-muted)] opacity-70 sm:opacity-0 sm:group-hover:opacity-100'
                          }`}
                          aria-label="Message actions"
                          aria-expanded={menuOpen}
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      ) : null}

                      <div
                        className={`rounded-2xl border transition-shadow ${
                          menuOpen ? 'ring-2 ring-[var(--nook-primary)]/40' : ''
                        } ${
                          msg.type === 'sticker' || msg.type === 'gif'
                            ? 'bg-transparent border-transparent p-0'
                            : msg.type === 'photo' || msg.type === 'video'
                            ? isSelf
                              ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] border-transparent p-1.5'
                              : 'bg-[var(--nook-surface)] text-[var(--nook-text)] border-[var(--nook-border)] p-1.5'
                            : isSelf
                            ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] border-transparent px-4 py-2.5 rounded-br-md'
                            : 'bg-[var(--nook-surface)] text-[var(--nook-text)] border-[var(--nook-border)] px-4 py-2.5 rounded-bl-md'
                        }`}
                      >
                        {msg.replyTo ? (
                          <div
                            className={`mb-2 px-2.5 py-1.5 rounded-xl text-xs border ${
                              isSelf
                                ? 'bg-black/15 border-white/15 text-white/90'
                                : 'bg-[var(--nook-surface-muted)] border-[var(--nook-border)] text-[var(--nook-text-muted)]'
                            }`}
                          >
                            <p className="font-semibold text-[11px]">{msg.replyTo.senderName}</p>
                            <p className="truncate max-w-[220px]">
                              {msg.replyTo.text || `[${msg.replyTo.type}]`}
                            </p>
                          </div>
                        ) : null}

                        {renderMessageContent(msg, isSelf)}

                        <div
                          className={`mt-1 flex items-center gap-1.5 text-[10px] font-mono-tabular ${
                            msg.type === 'sticker' || msg.type === 'gif'
                              ? 'text-[var(--nook-text-muted)] px-1'
                              : isSelf
                              ? 'opacity-80 justify-end'
                              : 'text-[var(--nook-text-muted)]'
                          }`}
                        >
                          <span>
                            {msgDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          {isSelf ? (
                            seenNames.length > 0 ? (
                              <span className="inline-flex items-center gap-0.5" title={`Seen by ${seenNames.join(', ')}`}>
                                <CheckCheck className="w-3 h-3" />
                                Seen by {seenNames.slice(0, 2).join(', ')}
                                {seenNames.length > 2 ? ` +${seenNames.length - 2}` : ''}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5">
                                <Check className="w-3 h-3" />
                                Sent
                              </span>
                            )
                          ) : null}
                        </div>
                      </div>

                      {!isSelf ? (
                        <button
                          type="button"
                          data-message-menu-trigger="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuId(menuOpen ? null : msg.id);
                          }}
                          className={`w-7 h-7 rounded-full flex items-center justify-center transition-opacity cursor-pointer ${
                            menuOpen
                              ? 'opacity-100 bg-[var(--nook-surface-muted)] text-[var(--nook-text)]'
                              : 'text-[var(--nook-text-muted)] hover:bg-[var(--nook-surface-muted)] opacity-70 sm:opacity-0 sm:group-hover:opacity-100'
                          }`}
                          aria-label="Message actions"
                          aria-expanded={menuOpen}
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      ) : null}

                      {/* Compact Message Actions Popover (opens directly below the message like WhatsApp) */}
                      {menuOpen ? (
                        <div
                          ref={openMenuRef}
                          onClick={(e) => e.stopPropagation()}
                          className={`absolute z-50 top-full pt-1 pb-2 w-max max-w-[232px] ${
                            isSelf ? 'right-0' : 'left-0'
                          }`}
                        >
                          <div className="rounded-xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xl p-1.5 space-y-1">
                            <div className="flex items-center justify-between gap-0.5 px-0.5 py-0.5 bg-[var(--nook-surface-muted)] rounded-lg">
                              {QUICK_REACTIONS.map((emoji) => {
                                const hasReacted = (msg.reactions?.[emoji] || []).includes(currentUid);
                                return (
                                  <button
                                    key={emoji}
                                    type="button"
                                    onClick={() => {
                                      void onToggleReaction(msg, emoji);
                                      setOpenMenuId(null);
                                    }}
                                    className={`w-7 h-7 rounded-md flex items-center justify-center text-sm transition-transform hover:scale-120 cursor-pointer ${
                                      hasReacted
                                        ? 'bg-[var(--nook-primary-soft)] ring-1 ring-[var(--nook-primary)]/40'
                                        : 'hover:bg-[var(--nook-surface)]'
                                    }`}
                                    aria-label={`React with ${emoji}`}
                                  >
                                    {emoji}
                                  </button>
                                );
                              })}
                            </div>

                            <div className="flex flex-wrap items-center gap-1 pt-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyTo({
                                    id: msg.id,
                                    senderName: msg.senderName,
                                    text: (msg.text || `[${msg.type}]`).slice(0, 150),
                                    type: msg.type,
                                  });
                                  setOpenMenuId(null);
                                }}
                                title="Reply"
                                className="flex-1 min-w-fit px-2 py-1 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap bg-[var(--nook-surface-muted)]/60 hover:bg-[var(--nook-surface-muted)] cursor-pointer"
                              >
                                <CornerUpLeft className="w-3 h-3 shrink-0" />
                                Reply
                              </button>

                              {(isSelf || (isRoomMode && canModerate)) ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    void onDeleteMessage(msg);
                                  }}
                                  title="Delete message"
                                  className="flex-1 min-w-fit px-2 py-1 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap bg-red-500/5 hover:bg-red-500/15 text-red-600 dark:text-red-400 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3 shrink-0" />
                                  Delete
                                </button>
                              ) : null}

                              {!isSelf && onRequestDirectChat ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    void onRequestDirectChat({
                                      uid: msg.senderUid,
                                      guestName: msg.senderName,
                                      themeIndex: msg.senderThemeIndex,
                                      photoDataUrl: msg.senderPhoto,
                                    });
                                  }}
                                  title="Request / Open 1-to-1 Chat"
                                  className="flex-1 min-w-fit px-2 py-1 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap bg-[var(--nook-surface-muted)]/60 hover:bg-[var(--nook-surface-muted)] cursor-pointer"
                                >
                                  <MessageSquarePlus className="w-3 h-3 shrink-0" />
                                  1-to-1
                                </button>
                              ) : null}

                              {!isSelf ? (
                                currentUserIsRegistered ? (
                                  msg.senderIsRegistered && onFriendAction ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        void onFriendAction({
                                          uid: msg.senderUid,
                                          guestName: msg.senderName,
                                          themeIndex: msg.senderThemeIndex,
                                          photoDataUrl: msg.senderPhoto,
                                          isRegistered: msg.senderIsRegistered,
                                        });
                                      }}
                                      title="Add / Accept Friend"
                                      className="flex-1 min-w-fit px-2 py-1 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap bg-[var(--nook-surface-muted)]/60 hover:bg-[var(--nook-surface-muted)] cursor-pointer"
                                    >
                                      <UserPlus className="w-3 h-3 shrink-0" />
                                      Friend
                                    </button>
                                  ) : null
                                ) : onUpgradeGoogle ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      onUpgradeGoogle();
                                    }}
                                    title="Sign in with Google for Friends"
                                    className="flex-1 min-w-fit px-2 py-1 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap bg-[var(--nook-primary-soft)] hover:opacity-90 text-[var(--nook-primary)] cursor-pointer"
                                  >
                                    <UserPlus className="w-3 h-3 shrink-0" />
                                    Friends
                                  </button>
                                ) : null
                              ) : null}

                              {!isSelf && isRoomMode && onReportMessage ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onReportMessage(msg);
                                  }}
                                  title="Report message"
                                  className="flex-1 min-w-fit px-2 py-1 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap bg-amber-500/5 hover:bg-amber-500/15 text-amber-600 dark:text-amber-400 cursor-pointer"
                                >
                                  <Flag className="w-3 h-3 shrink-0" />
                                  Report
                                </button>
                              ) : null}

                              {!isSelf && onBlockUser ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onBlockUser({ uid: msg.senderUid, guestName: msg.senderName });
                                  }}
                                  title="Block user"
                                  className="flex-1 min-w-fit px-2 py-1 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap bg-red-500/5 hover:bg-red-500/15 text-red-600 dark:text-red-400 cursor-pointer"
                                >
                                  <Ban className="w-3 h-3 shrink-0" />
                                  Block
                                </button>
                              ) : null}

                              {!isSelf && isRoomMode && canModerate && onMuteUser ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onMuteUser({ uid: msg.senderUid, guestName: msg.senderName });
                                  }}
                                  title="Temporarily mute"
                                  className="flex-1 min-w-fit px-2 py-1 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap bg-amber-500/5 hover:bg-amber-500/15 text-amber-600 dark:text-amber-400 cursor-pointer"
                                >
                                  <VolumeX className="w-3 h-3 shrink-0" />
                                  Mute
                                </button>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      ) : null}
                    </div>

                    {/* Reaction pills */}
                    {reactionEntries.length > 0 ? (
                      <div className="flex flex-wrap gap-1 mt-1 px-1">
                        {reactionEntries.map(([emoji, uids]) => {
                          const reacted = uids.includes(currentUid);
                          return (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => void onToggleReaction(msg, emoji)}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border cursor-pointer transition-colors ${
                                reacted
                                  ? 'bg-[var(--nook-primary-soft)] border-[var(--nook-primary)] text-[var(--nook-text)]'
                                  : 'bg-[var(--nook-surface)] border-[var(--nook-border)] text-[var(--nook-text-muted)]'
                              }`}
                            >
                              <span>{emoji}</span>
                              <span className="font-mono-tabular text-[11px] font-semibold">{uids.length}</span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                </div>
              </React.Fragment>
            );
          })
        )}
        <div ref={bottomRef} />
        </div>
      </div>

      {/* Composer or Muted Banner (WhatsApp-style spacious single row) */}
      <div className="border-t border-[var(--nook-border)] bg-[var(--nook-surface)] px-3 sm:px-6 py-2.5 shrink-0">
        <div className="max-w-5xl mx-auto w-full">
        {isCurrentlyMuted ? (
          <div className="rounded-2xl p-3.5 bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <VolumeX className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
              <div className="text-xs">
                <p className="font-semibold text-[var(--nook-text)]">
                  You are temporarily muted in this room
                </p>
                {activeMute?.reason ? (
                  <p className="text-[var(--nook-text-muted)]">Reason: {activeMute.reason}</p>
                ) : null}
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-200 text-xs font-mono-tabular font-bold shrink-0">
              {formatRemainingTime(muteUntilMs, nowMs)}
            </span>
          </div>
        ) : (
          <div className="space-y-2">
            {replyTo ? (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-[var(--nook-primary)]">
                    Replying to {replyTo.senderName}
                  </p>
                  <p className="text-[var(--nook-text-muted)] truncate">
                    {replyTo.text || `[${replyTo.type}]`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/10 cursor-pointer shrink-0"
                  aria-label="Cancel reply"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : null}

            {composerError ? (
              <div className="text-xs text-red-600 dark:text-red-400 px-1">{composerError}</div>
            ) : null}

            <div className="flex items-end gap-1.5 sm:gap-2">
              {/* Inline WhatsApp-style Attachment Controls */}
              <div className="flex items-center gap-0.5 sm:gap-1 shrink-0 pb-0.5">
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => setStickersOpen(true)}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-[var(--nook-text-muted)] hover:text-[var(--nook-primary)] hover:bg-[var(--nook-surface-muted)] transition-colors cursor-pointer"
                  title="Stickers & GIFs"
                  aria-label="Stickers and GIFs"
                >
                  <Smile className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => galleryInputRef.current?.click()}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-[var(--nook-text-muted)] hover:text-[var(--nook-primary)] hover:bg-[var(--nook-surface-muted)] transition-colors cursor-pointer"
                  title="Share photo from gallery"
                  aria-label="Share photo from gallery"
                >
                  <ImagePlus className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => setCameraMode('photo')}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-[var(--nook-text-muted)] hover:text-[var(--nook-primary)] hover:bg-[var(--nook-surface-muted)] transition-colors cursor-pointer"
                  title="Take photo with camera"
                  aria-label="Take photo with camera"
                >
                  <Camera className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => setCameraMode('video')}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    videoInputRef.current?.click();
                  }}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-[var(--nook-text-muted)] hover:text-[var(--nook-primary)] hover:bg-[var(--nook-surface-muted)] transition-colors cursor-pointer"
                  title="Record 10s video clip"
                  aria-label="Record 10s video clip"
                >
                  <Video className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 relative min-w-0">
                <textarea
                  rows={1}
                  maxLength={500}
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    triggerTyping(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendText();
                    }
                  }}
                  placeholder="Type a message…"
                  className="w-full min-h-[44px] max-h-32 px-4 py-2.5 rounded-3xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-[15px] leading-snug focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)] resize-none"
                />
                {draft.length >= 400 ? (
                  <span className="absolute right-3.5 bottom-2 text-[10px] font-mono-tabular text-[var(--nook-text-muted)]">
                    {draft.length}/500
                  </span>
                ) : null}
              </div>

              <button
                type="button"
                disabled={sending || !draft.trim()}
                onClick={() => void handleSendText()}
                className="h-[44px] px-4 sm:px-5 rounded-full bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-95 disabled:opacity-45 cursor-pointer shrink-0"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </button>

              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleGalleryUpload(e)}
              />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => void handleVideoFileUpload(e)}
              />
            </div>
          </div>
        )}
        </div>
      </div>

      <StickersGifsModal
        isOpen={stickersOpen}
        customStickers={customStickers}
        onClose={() => setStickersOpen(false)}
        onSendGif={(gifId) => {
          void onSendMessage({
            type: 'gif',
            gifId,
            replyTo: replyTo || undefined,
          });
          setReplyTo(null);
        }}
        onSendSticker={(sticker) => {
          void onSendMessage({
            type: 'sticker',
            sticker,
            replyTo: replyTo || undefined,
          });
          setReplyTo(null);
        }}
        onCreateCustomSticker={onCreateCustomSticker}
        onDeleteCustomSticker={onDeleteCustomSticker}
      />

      <CameraCaptureModal
        isOpen={cameraMode !== null}
        mode={cameraMode || 'photo'}
        onClose={() => setCameraMode(null)}
        onCapturePhoto={(dataUrl) => {
          void onSendMessage({
            type: 'photo',
            mediaUrl: dataUrl,
            replyTo: replyTo || undefined,
          });
          setReplyTo(null);
        }}
        onCaptureVideo={(dataUrl, durationSec) => {
          void onSendMessage({
            type: 'video',
            mediaUrl: dataUrl,
            mediaDurationSec: durationSec,
            replyTo: replyTo || undefined,
          });
          setReplyTo(null);
        }}
      />

      <VideoPlayerModal
        videoUrl={videoModal?.url || null}
        senderName={videoModal?.senderName}
        onClose={() => setVideoModal(null)}
      />

      <ImageLightboxModal
        imageUrl={imageModal?.url || null}
        senderName={imageModal?.senderName}
        caption={imageModal?.caption}
        onClose={() => setImageModal(null)}
      />
    </div>
  );
};

// Reference check helper
export { GLOBAL_ADMIN_EMAIL };
