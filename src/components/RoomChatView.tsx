import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Clock,
  Menu,
  Plus,
  Search,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { DEFAULT_ICEBREAKERS, FEATURED_ROOMS } from '../constants/rooms';
import {
  ChatMessage,
  CustomSticker,
  MessageType,
  PublicProfile,
  ReplyPayload,
  Room,
  RoomMember,
  RoomMute,
  StickerKind,
  StickerPayload,
  StickerShape,
} from '../types/nook';
import { MessageStream } from './MessageStream';
import { ParticipantsModal } from './MessageModals';
import { RoomIcon } from './RoomIcon';
import { VideoStagePanel } from './VideoStagePanel';

interface RoomChatViewProps {
  room: Room;
  allRooms: Room[];
  profile: PublicProfile;
  isGlobalAdmin: boolean;
  messages: ChatMessage[];
  members: RoomMember[];
  activeMute: RoomMute | null;
  blockedUids: Set<string>;
  totalUnread: number;
  inVideoStage: boolean;
  onToggleVideoStage: (next: boolean) => void;
  onBackToHub: () => void;
  onOpenRoomsDrawer: () => void;
  onSwitchRoom: (room: Room) => void;
  onOpenCreateRoom: () => void;
  onDeleteRoom?: (room: Room) => void;
  onOpenBlockedTab: () => void;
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
  onTypingChange: (isTyping: boolean) => void;
  onToggleReaction: (message: ChatMessage, emoji: string) => Promise<void>;
  onDeleteMessage: (message: ChatMessage) => Promise<void>;
  onSelectPerson: (person: {
    uid: string;
    guestName: string;
    themeIndex: number;
    photoDataUrl?: string;
    isRegistered: boolean;
  }) => void;
  onRequestDirectChat: (person: {
    uid: string;
    guestName: string;
    themeIndex: number;
    photoDataUrl?: string;
  }) => Promise<void>;
  onFriendAction: (person: {
    uid: string;
    guestName: string;
    themeIndex: number;
    photoDataUrl?: string;
    isRegistered: boolean;
  }) => Promise<void>;
  onUpgradeGoogle: () => void;
  onReportMessage: (message: ChatMessage) => void;
  onBlockUser: (person: { uid: string; guestName: string }) => void;
  onMuteUser: (person: { uid: string; guestName: string }) => void;
  onCreateCustomSticker: (data: {
    kind: StickerKind;
    shape: StickerShape;
    label: string;
    colorHex: string;
    imageDataUrl?: string;
  }) => Promise<void>;
  onDeleteCustomSticker: (id: string) => Promise<void>;
}

export const RoomChatView: React.FC<RoomChatViewProps> = ({
  room,
  allRooms,
  profile,
  isGlobalAdmin,
  messages,
  members,
  activeMute,
  blockedUids,
  totalUnread,
  inVideoStage,
  onToggleVideoStage,
  onBackToHub,
  onOpenRoomsDrawer,
  onSwitchRoom,
  onOpenCreateRoom,
  onDeleteRoom,
  onOpenBlockedTab,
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
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [participantsOpen, setParticipantsOpen] = useState(false);

  const visibleOnlineMembers = useMemo(
    () => members.filter((m) => m.isOnline && !blockedUids.has(m.uid)),
    [members, blockedUids]
  );

  const typingNames = useMemo(
    () =>
      visibleOnlineMembers
        .filter((m) => m.isTyping && m.uid !== profile.uid)
        .map((m) => m.guestName),
    [visibleOnlineMembers, profile.uid]
  );

  const searchMatchCount = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return 0;
    return messages.filter((msg) => {
      if (blockedUids.has(msg.senderUid)) return false;
      return (
        (msg.text || '').toLowerCase().includes(q) ||
        msg.senderName.toLowerCase().includes(q)
      );
    }).length;
  }, [messages, searchQuery, blockedUids]);

  const icebreakers =
    FEATURED_ROOMS.find((r) => r.id === room.id)?.icebreakers || DEFAULT_ICEBREAKERS;

  const canDeleteRoom = !room.isFeatured && (room.hostUid === profile.uid || isGlobalAdmin) && Boolean(onDeleteRoom);

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 bg-[var(--nook-bg)]">
      {/* Room Header */}
      <div className="border-b border-[var(--nook-border)] bg-[var(--nook-surface)] px-3 sm:px-5 py-2.5 space-y-2 shrink-0">
        {/* Top Row: Back / Drawer + Horizontal Room Switcher Chips */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackToHub}
            className="h-8 px-2.5 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold inline-flex items-center gap-1 hover:opacity-85 cursor-pointer shrink-0"
            title="Back to Rooms Hub"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Rooms</span>
          </button>

          <button
            type="button"
            onClick={onOpenRoomsDrawer}
            className="lg:hidden relative h-8 px-2.5 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
            aria-label="Open rooms menu"
          >
            <Menu className="w-3.5 h-3.5" />
            {totalUnread > 0 ? (
              <span className="min-w-[16px] h-4 px-1 rounded-full bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-[10px] font-mono-tabular font-bold flex items-center justify-center">
                {totalUnread}
              </span>
            ) : null}
          </button>

          <div className="flex-1 flex items-center gap-1.5 overflow-x-auto nook-scroll py-0.5">
            {allRooms.map((r) => {
              const active = r.id === room.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onSwitchRoom(r)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)]'
                      : 'bg-[var(--nook-surface-muted)] text-[var(--nook-text-muted)] hover:text-[var(--nook-text)]'
                  }`}
                >
                  <RoomIcon icon={r.icon} className="w-3 h-3" />
                  <span>{r.name}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={onOpenCreateRoom}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-dashed border-[var(--nook-border)] text-xs font-semibold text-[var(--nook-primary)] hover:bg-[var(--nook-primary-soft)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              New room
            </button>
          </div>
        </div>

        {/* Second Row: Subtitle + Online members pill + Blocked pill + Video Chat + 24h badge + Delete + Search */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="min-w-0 flex-1 basis-[180px]">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display font-bold text-sm sm:text-base truncate">{room.name}</h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--nook-surface-muted)] text-[10px] font-semibold text-[var(--nook-text-muted)] shrink-0">
                <Clock className="w-2.5 h-2.5" />
                24h auto-delete
              </span>
            </div>
            <p className="text-xs text-[var(--nook-text-muted)] truncate">{room.topic}</p>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => setParticipantsOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold hover:opacity-85 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-[var(--nook-primary)]" />
              <span className="font-mono-tabular">{visibleOnlineMembers.length}</span>
              <span className="hidden sm:inline">online</span>
            </button>

            {blockedUids.size > 0 ? (
              <button
                type="button"
                onClick={onOpenBlockedTab}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-red-500/10 text-red-700 dark:text-red-300 text-xs font-semibold cursor-pointer"
              >
                <Ban className="w-3 h-3" />
                <span className="font-mono-tabular">{blockedUids.size}</span>
                <span className="hidden sm:inline">blocked</span>
              </button>
            ) : null}

            {room.videoEnabled ? (
              <button
                type="button"
                onClick={() => onToggleVideoStage(!inVideoStage)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                  inVideoStage
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[var(--nook-primary-soft)] text-[var(--nook-primary)] hover:opacity-90'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>{inVideoStage ? 'Stage On' : 'Video Chat'}</span>
              </button>
            ) : null}

            {canDeleteRoom ? (
              <button
                type="button"
                onClick={() => onDeleteRoom?.(room)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-red-500/10 text-red-700 dark:text-red-300 text-xs font-semibold hover:bg-red-500/20 cursor-pointer"
                title="Delete room"
                aria-label="Delete room"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Delete</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => {
                setSearchOpen((prev) => !prev);
                if (searchOpen) setSearchQuery('');
              }}
              className={`w-8 h-8 rounded-full flex items-center justify-center border cursor-pointer ${
                searchOpen
                  ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] border-transparent'
                  : 'bg-[var(--nook-surface-muted)] border-[var(--nook-border)]'
              }`}
              title="Search messages"
              aria-label="Search messages"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Live Typing Banner */}
        {typingNames.length > 0 ? (
          <div className="text-xs font-medium text-[var(--nook-primary)] flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--nook-primary)] animate-pulse" />
            <span>
              {typingNames.length === 1
                ? `${typingNames[0]} is typing…`
                : `${typingNames.slice(0, 2).join(', ')} are typing…`}
            </span>
          </div>
        ) : null}

        {/* In-Room Message Search Bar */}
        {searchOpen ? (
          <div className="flex items-center gap-2 pt-0.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[var(--nook-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search messages or guest names…"
                className="w-full h-9 pl-8 pr-8 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)]"
                autoFocus
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--nook-text-muted)] hover:text-[var(--nook-text)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </div>
            {searchQuery.trim() ? (
              <span className="text-xs font-mono-tabular text-[var(--nook-text-muted)] shrink-0">
                {searchMatchCount} match{searchMatchCount === 1 ? '' : 'es'}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Expandable Live Video Stage */}
      {room.videoEnabled && inVideoStage ? (
        <VideoStagePanel
          roomId={room.id}
          currentUid={profile.uid}
          currentName={profile.guestName}
          currentThemeIndex={profile.themeIndex}
          currentPhoto={profile.photoDataUrl}
          stageMembers={members}
          blockedUids={blockedUids}
          onLeaveStage={() => onToggleVideoStage(false)}
        />
      ) : null}

      {/* Message Stream */}
      <MessageStream
        messages={messages}
        currentUid={profile.uid}
        currentUserIsRegistered={profile.isRegistered}
        isRoomMode={true}
        roomHostUid={room.hostUid}
        isGlobalAdmin={isGlobalAdmin}
        blockedUids={blockedUids}
        searchQuery={searchQuery}
        icebreakers={icebreakers}
        activeMute={activeMute}
        customStickers={customStickers}
        onSendMessage={onSendMessage}
        onTypingChange={onTypingChange}
        onToggleReaction={onToggleReaction}
        onDeleteMessage={onDeleteMessage}
        onSelectPerson={onSelectPerson}
        onRequestDirectChat={onRequestDirectChat}
        onFriendAction={onFriendAction}
        onUpgradeGoogle={onUpgradeGoogle}
        onReportMessage={onReportMessage}
        onBlockUser={onBlockUser}
        onMuteUser={onMuteUser}
        onCreateCustomSticker={onCreateCustomSticker}
        onDeleteCustomSticker={onDeleteCustomSticker}
      />

      <ParticipantsModal
        isOpen={participantsOpen}
        roomName={room.name}
        hostUid={room.hostUid}
        members={members}
        blockedUids={blockedUids}
        currentUid={profile.uid}
        onClose={() => setParticipantsOpen(false)}
        onSelectPerson={onSelectPerson}
      />
    </div>
  );
};
