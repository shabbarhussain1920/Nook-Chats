import React from 'react';
import { Clock, Mail, Moon, Plus, ShieldAlert, Sun } from 'lucide-react';
import { PublicProfile, Room } from '../types/nook';
import { Avatar } from './Avatar';
import { RoomsDirectoryList } from './RoomsDirectoryList';

interface HubTopBarProps {
  profile: PublicProfile;
  pendingDirectCount: number;
  pendingFriendCount: number;
  openReportCount: number;
  showModerationButton: boolean;
  isDark: boolean;
  backgroundRoom?: {
    id: string;
    name: string;
    unreadCount: number;
    inVideoStage: boolean;
  } | null;
  onReturnToBackgroundRoom?: () => void;
  onGoHome: () => void;
  onToggleDark: () => void;
  onOpenInbox: () => void;
  onOpenProfile: () => void;
  onOpenModeration: () => void;
}

export const HubTopBar: React.FC<HubTopBarProps> = ({
  profile,
  pendingDirectCount,
  pendingFriendCount,
  openReportCount,
  showModerationButton,
  isDark,
  backgroundRoom,
  onReturnToBackgroundRoom,
  onGoHome,
  onToggleDark,
  onOpenInbox,
  onOpenProfile,
  onOpenModeration,
}) => {
  return (
    <header className="h-12 sm:h-14 px-2.5 sm:px-6 border-b border-[var(--nook-border)] bg-[var(--nook-surface)] flex items-center justify-between gap-2 shrink-0">
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            onGoHome();
          }}
          className="font-display font-extrabold text-base sm:text-lg tracking-tight leading-none text-[var(--nook-text)] hover:text-[var(--nook-primary)] transition-colors cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nook-primary)] shrink-0"
          aria-label="Nook — Go to home page"
          title="Go to Home"
        >
          Nook
        </a>
        {backgroundRoom && onReturnToBackgroundRoom ? (
          <button
            type="button"
            onClick={onReturnToBackgroundRoom}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 cursor-pointer min-w-0 max-w-[165px] sm:max-w-[240px]"
            title={`Return to active group "${backgroundRoom.name}"`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <span className="truncate">{backgroundRoom.name}</span>
            {backgroundRoom.unreadCount > 0 ? (
              <span className="min-w-[16px] h-4 px-1 rounded-full bg-emerald-600 text-white text-[10px] font-mono-tabular font-bold flex items-center justify-center shrink-0">
                {backgroundRoom.unreadCount}
              </span>
            ) : null}
          </button>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--nook-primary-soft)] text-[var(--nook-primary)] shrink-0 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
            Live
          </span>
        )}
      </div>

      <div className="flex items-center gap-1 sm:gap-2 min-w-0">
        <button
          type="button"
          onClick={onToggleDark}
          className="w-8 h-8 sm:w-auto sm:h-9 sm:px-3 rounded-full flex items-center justify-center gap-1.5 bg-[var(--nook-surface-muted)] hover:opacity-85 cursor-pointer text-xs font-semibold shrink-0"
          aria-label={isDark ? 'Switch to light (normal) mode' : 'Switch to dark mode'}
          title={isDark ? 'Switch to normal mode' : 'Switch to dark mode'}
        >
          {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          <span className="hidden sm:inline">{isDark ? 'Normal' : 'Dark'}</span>
        </button>

        {showModerationButton ? (
          <button
            type="button"
            onClick={onOpenModeration}
            className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center bg-[var(--nook-surface-muted)] hover:opacity-85 cursor-pointer shrink-0"
            title="Moderation Queue"
            aria-label="Open moderation queue"
          >
            <ShieldAlert className="w-4 h-4 text-[var(--nook-primary)]" />
            {openReportCount > 0 ? (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-red-600 text-white text-[10px] font-mono-tabular font-bold flex items-center justify-center">
                {openReportCount}
              </span>
            ) : null}
          </button>
        ) : null}

        <button
          type="button"
          onClick={onOpenInbox}
          className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center bg-[var(--nook-surface-muted)] hover:opacity-85 cursor-pointer shrink-0"
          title="Friend Messages & Notifications"
          aria-label="Open friend messages and notifications"
        >
          <Mail className="w-4 h-4" />
          {pendingDirectCount > 0 ? (
            <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-[10px] font-mono-tabular font-bold flex items-center justify-center">
              {pendingDirectCount}
            </span>
          ) : null}
        </button>

        <button
          type="button"
          onClick={onOpenProfile}
          className="relative flex items-center gap-1.5 sm:gap-2 pl-1 pr-2 sm:pl-1.5 sm:pr-3 py-0.5 sm:py-1 rounded-full bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] hover:opacity-90 cursor-pointer min-w-0 max-w-[120px] sm:max-w-none"
          aria-label="Open profile"
          title={profile.guestName}
        >
          <Avatar
            name={profile.guestName}
            themeIndex={profile.themeIndex}
            photoDataUrl={profile.photoDataUrl}
            size="xs"
          />
          <span className="text-[11px] sm:text-xs font-semibold truncate">{profile.guestName}</span>
          {pendingFriendCount > 0 ? (
            <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-[10px] font-mono-tabular font-bold flex items-center justify-center shrink-0">
              {pendingFriendCount}
            </span>
          ) : null}
        </button>
      </div>
    </header>
  );
};

interface RoomsLandingPaneProps {
  profile: PublicProfile;
  featuredRooms: Room[];
  customRooms: Room[];
  isAdmin: boolean;
  unreadByRoom: Record<string, number>;
  onlineCountByRoom?: Record<string, number>;
  typingByRoom: Record<string, string[]>;
  friendsSection?: React.ReactNode;
  onSelectRoom: (room: Room) => void;
  onOpenCreateRoom: () => void;
  onDeleteRoom: (room: Room) => void;
}

export const RoomsLandingPane: React.FC<RoomsLandingPaneProps> = ({
  profile,
  featuredRooms,
  customRooms,
  isAdmin,
  unreadByRoom,
  onlineCountByRoom,
  typingByRoom,
  friendsSection,
  onSelectRoom,
  onOpenCreateRoom,
  onDeleteRoom,
}) => {
  return (
    <div className="flex-1 overflow-y-auto nook-scroll p-4 sm:p-6 lg:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Hero Welcome Card */}
        <section className="rounded-3xl p-5 sm:p-7 bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--nook-surface-muted)] text-[11px] font-semibold text-[var(--nook-text-muted)]">
              <Clock className="w-3 h-3 text-[var(--nook-primary)]" />
              24h auto-delete
            </div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight">
              Welcome, {profile.guestName}
            </h1>
            <p className="text-sm text-[var(--nook-text-muted)]">
              Join any room below, chat 1-to-1 with friends, or create your own 24-hour space.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenCreateRoom}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-sm font-semibold hover:opacity-95 transition-opacity cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Create room
          </button>
        </section>

        {friendsSection}

        <RoomsDirectoryList
          featuredRooms={featuredRooms}
          customRooms={customRooms}
          currentUid={profile.uid}
          isAdmin={isAdmin}
          activeRoomId={null}
          unreadByRoom={unreadByRoom}
          onlineCountByRoom={onlineCountByRoom}
          typingByRoom={typingByRoom}
          onSelectRoom={onSelectRoom}
          onOpenCreateRoom={onOpenCreateRoom}
          onDeleteRoom={onDeleteRoom}
        />
      </div>
    </div>
  );
};
