import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Bell,
  BellOff,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  Search,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { DEFAULT_ICEBREAKERS, FEATURED_ROOMS } from '../constants/rooms';
import { BADGE_THEMES } from '../constants/themes';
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
  sidebarCollapsed: boolean;
  showJoinLeaveAlerts: boolean;
  onToggleJoinLeaveAlerts: () => void;
  onLeaveRoom: () => void;
  onToggleSidebar: () => void;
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
  profile,
  isGlobalAdmin,
  messages,
  members,
  activeMute,
  blockedUids,
  totalUnread,
  inVideoStage,
  sidebarCollapsed,
  showJoinLeaveAlerts,
  onToggleJoinLeaveAlerts,
  onLeaveRoom,
  onToggleSidebar,
  onToggleVideoStage,
  onBackToHub,
  onOpenRoomsDrawer,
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
  const [expandedVideo, setExpandedVideo] = useState(false);
  const [stageInitialVideo, setStageInitialVideo] = useState(true);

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
      if (msg.type === 'system' && !showJoinLeaveAlerts) return false;
      if (blockedUids.has(msg.senderUid)) return false;
      return (
        (msg.text || '').toLowerCase().includes(q) ||
        msg.senderName.toLowerCase().includes(q)
      );
    }).length;
  }, [messages, searchQuery, blockedUids, showJoinLeaveAlerts]);

  const icebreakers =
    FEATURED_ROOMS.find((r) => r.id === room.id)?.icebreakers || DEFAULT_ICEBREAKERS;

  const canDeleteRoom =
    !room.isFeatured && (room.hostUid === profile.uid || isGlobalAdmin) && Boolean(onDeleteRoom);

  const roomAccent = BADGE_THEMES[room.themeIndex]?.swatch || '#C85A32';

  const handleToggleStage = (next: boolean, withVideo: boolean = true) => {
    if (!next) {
      setExpandedVideo(false);
    } else {
      setStageInitialVideo(withVideo);
    }
    onToggleVideoStage(next);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 bg-[var(--nook-bg)]">
      {/* Responsive Room Header: Two clear rows below xl, single spacious row on xl+ */}
      <div className="border-b border-[var(--nook-border)] bg-[var(--nook-surface)] px-2 sm:px-5 py-2 sm:py-2.5 space-y-2 shrink-0">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2">
          {/* Row 1 (below xl) / Left Identity Cluster (xl+) */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            {/* Desktop Sidebar Collapse/Expand */}
            <button
              type="button"
              onClick={onToggleSidebar}
              className="hidden lg:inline-flex w-9 h-9 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] items-center justify-center hover:opacity-85 cursor-pointer shrink-0"
              title={sidebarCollapsed ? 'Show rooms sidebar' : 'Expand chat window'}
              aria-label={sidebarCollapsed ? 'Show rooms sidebar' : 'Expand chat window'}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>

            {/* Mobile Back */}
            <button
              type="button"
              onClick={onBackToHub}
              className="lg:hidden w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] inline-flex items-center justify-center hover:opacity-85 cursor-pointer shrink-0"
              title="Back to Rooms Hub"
              aria-label="Back to Rooms Hub"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            {/* Room Identity */}
            <div
              className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl shrink-0 flex items-center justify-center text-white shadow-2xs"
              style={{ backgroundColor: roomAccent }}
            >
              <RoomIcon icon={room.icon} className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h2 className="font-display font-bold text-sm sm:text-base truncate leading-tight">
                  {room.name}
                </h2>
                <span className="hidden 2xl:inline text-xs text-[var(--nook-text-muted)] shrink-0">
                  · 24h messages
                </span>
              </div>
              {typingNames.length > 0 ? (
                <p className="text-xs font-medium text-[var(--nook-primary)] truncate">
                  {typingNames.length === 1
                    ? `${typingNames[0]} is typing…`
                    : `${typingNames.slice(0, 2).join(', ')} are typing…`}
                </p>
              ) : (
                <p className="text-[11px] sm:text-xs text-[var(--nook-text-muted)] truncate">
                  {room.topic}
                </p>
              )}
            </div>

            {/* Mobile Rooms Drawer button aligned cleanly at the right edge of Row 1 */}
            <button
              type="button"
              onClick={onOpenRoomsDrawer}
              className="lg:hidden relative h-8 sm:h-9 px-2.5 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
              aria-label="Open rooms menu"
              title="Switch rooms"
            >
              <Menu className="w-4 h-4" />
              {totalUnread > 0 ? (
                <span className="min-w-[16px] h-4 px-1 rounded-full bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-[10px] font-mono-tabular font-bold flex items-center justify-center">
                  {totalUnread}
                </span>
              ) : null}
            </button>
          </div>

          {/* Row 2 (single horizontal action line below xl) / Right Action Cluster (xl+) */}
          <div className="flex flex-nowrap items-center justify-between xl:justify-end gap-1 sm:gap-1.5 pt-1.5 xl:pt-0 border-t border-[var(--nook-border)]/60 xl:border-t-0 min-w-0 overflow-x-auto no-scrollbar">
            <div className="flex flex-nowrap items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setParticipantsOpen(true)}
                className="inline-flex items-center justify-center gap-1 sm:gap-1.5 h-8 sm:h-9 px-2 sm:px-3 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-[11px] sm:text-xs font-semibold hover:opacity-85 cursor-pointer whitespace-nowrap shrink-0"
                title={`${visibleOnlineMembers.length} online — view participants`}
              >
                <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[var(--nook-primary)] shrink-0" />
                <span className="font-mono-tabular">{visibleOnlineMembers.length}</span>
                <span className="hidden sm:inline">online</span>
              </button>

              {blockedUids.size > 0 ? (
                <button
                  type="button"
                  onClick={onOpenBlockedTab}
                  className="inline-flex items-center justify-center gap-1 h-8 sm:h-9 px-1.5 sm:px-2 rounded-xl bg-red-500/10 text-red-700 dark:text-red-300 text-[11px] sm:text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  title="Manage blocked users"
                >
                  <Ban className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-mono-tabular">{blockedUids.size}</span>
                </button>
              ) : null}
            </div>

            <div className="flex flex-nowrap items-center justify-end gap-1 sm:gap-1.5 shrink-0 ml-auto">
              {room.videoEnabled ? (
                inVideoStage ? (
                  <button
                    type="button"
                    onClick={() => handleToggleStage(false)}
                    className="inline-flex items-center justify-center gap-1 sm:gap-1.5 h-8 sm:h-9 px-2 sm:px-3 rounded-xl text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap bg-emerald-600 text-white shrink-0"
                    title="Leave live call"
                  >
                    {stageInitialVideo ? (
                      <Video className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    ) : (
                      <Phone className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    )}
                    <span>In Call</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleToggleStage(true, false)}
                      className="inline-flex items-center justify-center gap-1 sm:gap-1.5 h-8 sm:h-9 px-2 sm:px-3 rounded-xl text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-[var(--nook-text)] hover:opacity-85 shrink-0"
                      title="Join group call with voice only (no video)"
                    >
                      <Phone className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[var(--nook-primary)] shrink-0" />
                      <span>Voice</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleStage(true, true)}
                      className="inline-flex items-center justify-center gap-1 sm:gap-1.5 h-8 sm:h-9 px-2 sm:px-3 rounded-xl text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap bg-[var(--nook-primary-soft)] text-[var(--nook-primary)] hover:opacity-90 shrink-0"
                      title="Join group call with video"
                    >
                      <Video className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                      <span>Video</span>
                    </button>
                  </>
                )
              ) : null}

              <button
                type="button"
                onClick={onToggleJoinLeaveAlerts}
                className={`inline-flex items-center justify-center gap-1 w-8 h-8 sm:w-auto sm:h-9 sm:px-2.5 rounded-xl border text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors shrink-0 ${
                  showJoinLeaveAlerts
                    ? 'bg-[var(--nook-primary-soft)] border-[var(--nook-primary)]/30 text-[var(--nook-primary)]'
                    : 'bg-[var(--nook-surface-muted)] border-[var(--nook-border)] text-[var(--nook-text-muted)]'
                }`}
                title={
                  showJoinLeaveAlerts
                    ? 'Join & leave chat alerts are ON (click to turn off)'
                    : 'Join & leave chat alerts are OFF (click to turn on)'
                }
                aria-label={
                  showJoinLeaveAlerts
                    ? 'Disable join and leave chat notifications'
                    : 'Enable join and leave chat notifications'
                }
                aria-pressed={showJoinLeaveAlerts}
              >
                {showJoinLeaveAlerts ? (
                  <Bell className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                ) : (
                  <BellOff className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                )}
                <span className="hidden 2xl:inline">
                  {showJoinLeaveAlerts ? 'Alerts On' : 'Alerts Off'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSearchOpen((prev) => !prev);
                  if (searchOpen) setSearchQuery('');
                }}
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center border cursor-pointer shrink-0 ${
                  searchOpen
                    ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] border-transparent'
                    : 'bg-[var(--nook-surface-muted)] border-[var(--nook-border)]'
                }`}
                title="Search messages"
                aria-label="Search messages"
              >
                <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>

              {canDeleteRoom ? (
                <button
                  type="button"
                  onClick={() => onDeleteRoom?.(room)}
                  className="inline-flex items-center justify-center gap-1 w-8 h-8 sm:w-auto sm:h-9 sm:px-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-700 dark:text-red-300 text-[11px] sm:text-xs font-semibold hover:bg-red-500/20 cursor-pointer whitespace-nowrap shrink-0"
                  title="Delete room"
                  aria-label="Delete room"
                >
                  <Trash2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span className="hidden md:inline">Delete</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={onLeaveRoom}
                className="inline-flex items-center justify-center gap-1 sm:gap-1.5 h-8 sm:h-9 px-2 sm:px-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-[11px] sm:text-xs font-semibold hover:bg-red-500/20 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                title="Leave this group"
                aria-label="Leave this group"
              >
                <LogOut className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>Leave</span>
              </button>
            </div>
          </div>
        </div>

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

      {/* Main Split Workspace: Side-by-Side on Desktop during Video Call, Compact Strip + Full Chat on Mobile */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 min-w-0 overflow-hidden">
        {room.videoEnabled && inVideoStage ? (
          <VideoStagePanel
            roomId={room.id}
            currentUid={profile.uid}
            currentName={profile.guestName}
            currentThemeIndex={profile.themeIndex}
            currentPhoto={profile.photoDataUrl}
            stageMembers={members}
            blockedUids={blockedUids}
            initialVideoEnabled={stageInitialVideo}
            expandedVideo={expandedVideo}
            onToggleExpandVideo={() => setExpandedVideo((v) => !v)}
            onLeaveStage={() => handleToggleStage(false)}
          />
        ) : null}

        <div
          className={`flex-1 flex flex-col min-h-0 min-w-0 ${
            room.videoEnabled && inVideoStage && expandedVideo ? 'lg:hidden' : ''
          }`}
        >
          <MessageStream
            messages={messages}
            currentUid={profile.uid}
            currentUserIsRegistered={profile.isRegistered}
            isRoomMode={true}
            roomHostUid={room.hostUid}
            isGlobalAdmin={isGlobalAdmin}
            blockedUids={blockedUids}
            searchQuery={searchQuery}
            showSystemNotices={showJoinLeaveAlerts}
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
        </div>
      </div>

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
