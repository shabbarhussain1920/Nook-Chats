import React from 'react';
import { Clock, Plus, Shield, Trash2, Video } from 'lucide-react';
import { BADGE_THEMES } from '../constants/themes';
import { Room } from '../types/nook';
import { RoomIcon } from './RoomIcon';

interface RoomRowProps {
  room: Room;
  currentUid: string;
  isAdmin: boolean;
  isSelected: boolean;
  unreadCount: number;
  typingNames: string[];
  onSelect: (room: Room) => void;
  onDelete?: (room: Room) => void;
}

export const RoomRowCard: React.FC<RoomRowProps> = ({
  room,
  currentUid,
  isAdmin,
  isSelected,
  unreadCount,
  typingNames,
  onSelect,
  onDelete,
}) => {
  const accent = BADGE_THEMES[room.themeIndex]?.swatch || '#C85A32';
  const isHost = room.hostUid === currentUid;
  const canDelete = !room.isFeatured && (isHost || isAdmin) && Boolean(onDelete);

  return (
    <div
      className={`w-full rounded-2xl border transition-all flex items-center gap-2 pr-2.5 ${
        isSelected
          ? 'bg-[var(--nook-primary-soft)] border-[var(--nook-primary)]'
          : 'bg-[var(--nook-surface)] border-[var(--nook-border)] hover:bg-[var(--nook-surface-muted)]'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(room)}
        className="flex-1 min-w-0 text-left p-3.5 cursor-pointer flex items-center gap-3.5"
      >
        <div
          className="w-11 h-11 rounded-2xl shrink-0 flex items-center justify-center text-white shadow-2xs"
          style={{ backgroundColor: accent }}
        >
          <RoomIcon icon={room.icon} className="w-5 h-5" />
        </div>

        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-display font-bold text-sm truncate text-[var(--nook-text)]">
              {room.name}
            </span>
            {room.videoEnabled ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--nook-primary-soft)] text-[var(--nook-primary)]">
                <Video className="w-2.5 h-2.5" />
                Video
              </span>
            ) : null}
            {isHost ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                <Shield className="w-2.5 h-2.5" />
                Host
              </span>
            ) : isAdmin ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                <Shield className="w-2.5 h-2.5" />
                Admin
              </span>
            ) : null}
          </div>

          {typingNames.length > 0 ? (
            <p className="text-xs font-medium text-[var(--nook-primary)] truncate">
              {typingNames.length === 1
                ? `${typingNames[0]} is typing…`
                : `${typingNames.slice(0, 2).join(', ')} are typing…`}
            </p>
          ) : (
            <p className="text-xs text-[var(--nook-text-muted)] truncate">{room.topic}</p>
          )}
        </div>

        {unreadCount > 0 ? (
          <span className="min-w-[24px] h-6 px-2 rounded-full bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-mono-tabular font-bold flex items-center justify-center shrink-0">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </button>

      {canDelete ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete?.(room);
          }}
          className="w-8 h-8 rounded-xl flex items-center justify-center text-[var(--nook-text-muted)] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer shrink-0"
          title="Delete room"
          aria-label={`Delete ${room.name}`}
        >
          <Trash2 className="w-4 h-4" />
        </button>
      ) : null}
    </div>
  );
};

interface RoomsDirectoryProps {
  featuredRooms: Room[];
  customRooms: Room[];
  currentUid: string;
  isAdmin: boolean;
  activeRoomId: string | null;
  unreadByRoom: Record<string, number>;
  typingByRoom: Record<string, string[]>;
  onSelectRoom: (room: Room) => void;
  onOpenCreateRoom: () => void;
  onDeleteRoom?: (room: Room) => void;
  compact?: boolean;
}

export const RoomsDirectoryList: React.FC<RoomsDirectoryProps> = ({
  featuredRooms,
  customRooms,
  currentUid,
  isAdmin,
  activeRoomId,
  unreadByRoom,
  typingByRoom,
  onSelectRoom,
  onOpenCreateRoom,
  onDeleteRoom,
  compact = false,
}) => {
  return (
    <div className={compact ? 'space-y-5' : 'space-y-6'}>
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-display font-bold text-xs uppercase tracking-wider text-[var(--nook-text-muted)]">
            Featured rooms
          </h2>
          <span className="text-xs font-mono-tabular text-[var(--nook-text-muted)]">
            {featuredRooms.length}
          </span>
        </div>
        <div className={compact ? 'space-y-2' : 'grid grid-cols-1 md:grid-cols-2 gap-3'}>
          {featuredRooms.map((room) => (
            <RoomRowCard
              key={room.id}
              room={room}
              currentUid={currentUid}
              isAdmin={isAdmin}
              isSelected={activeRoomId === room.id}
              unreadCount={unreadByRoom[room.id] || 0}
              typingNames={typingByRoom[room.id] || []}
              onSelect={onSelectRoom}
            />
          ))}
        </div>
      </section>

      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-display font-bold text-xs uppercase tracking-wider text-[var(--nook-text-muted)] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            Community-created rooms (24h)
          </h2>
          <span className="text-xs font-mono-tabular text-[var(--nook-text-muted)]">
            {customRooms.length}
          </span>
        </div>

        {customRooms.length === 0 ? (
          <div className="rounded-2xl p-5 bg-[var(--nook-surface)] border border-dashed border-[var(--nook-border)] text-center space-y-2.5">
            <p className="text-sm font-medium text-[var(--nook-text)]">
              No community rooms active right now
            </p>
            <p className="text-xs text-[var(--nook-text-muted)]">
              Start a 24-hour space for your topic, study session, or quick video hangout.
            </p>
            <button
              type="button"
              onClick={onOpenCreateRoom}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-semibold hover:opacity-95 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create 24h room
            </button>
          </div>
        ) : (
          <div className={compact ? 'space-y-2' : 'grid grid-cols-1 md:grid-cols-2 gap-3'}>
            {customRooms.map((room) => (
              <RoomRowCard
                key={room.id}
                room={room}
                currentUid={currentUid}
                isAdmin={isAdmin}
                isSelected={activeRoomId === room.id}
                unreadCount={unreadByRoom[room.id] || 0}
                typingNames={typingByRoom[room.id] || []}
                onSelect={onSelectRoom}
                onDelete={onDeleteRoom}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
