import React, { useEffect, useState } from 'react';
import { Bell, Clock, MessageSquare, Video, X } from 'lucide-react';
import { BADGE_THEMES } from '../constants/themes';
import { RoomIconType } from '../types/nook';
import { ROOM_ICONS, RoomIcon } from './RoomIcon';

interface CreateRoomModalProps {
  isOpen: boolean;
  defaultThemeIndex: number;
  onClose: () => void;
  onCreateRoom: (data: {
    name: string;
    topic: string;
    icon: RoomIconType;
    themeIndex: number;
    videoEnabled: boolean;
    notifyJoinLeave: boolean;
  }) => Promise<void>;
}

export const CreateRoomModal: React.FC<CreateRoomModalProps> = ({
  isOpen,
  defaultThemeIndex,
  onClose,
  onCreateRoom,
}) => {
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');
  const [icon, setIcon] = useState<RoomIconType>('chat');
  const [themeIndex, setThemeIndex] = useState(defaultThemeIndex);
  const [videoEnabled, setVideoEnabled] = useState(false);
  const [notifyJoinLeave, setNotifyJoinLeave] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setThemeIndex(defaultThemeIndex);
      setError(null);
    }
  }, [isOpen, defaultThemeIndex]);

  if (!isOpen) return null;

  const trimmedName = name.trim();
  const trimmedTopic = topic.trim();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (trimmedName.length < 2 || trimmedName.length > 32) {
      setError('Room name must be 2–32 characters.');
      return;
    }
    if (trimmedTopic.length < 2 || trimmedTopic.length > 80) {
      setError('Topic or vibe must be 2–80 characters.');
      return;
    }
    setSubmitting(true);
    try {
      await onCreateRoom({
        name: trimmedName,
        topic: trimmedTopic,
        icon,
        themeIndex,
        videoEnabled,
        notifyJoinLeave,
      });
      setName('');
      setTopic('');
      setIcon('chat');
      setVideoEnabled(false);
      setNotifyJoinLeave(true);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create room.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90dvh] rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 sm:px-6 py-3.5 sm:py-4 border-b border-[var(--nook-border)] shrink-0">
          <div>
            <h2 className="font-display font-bold text-base sm:text-lg">Create 24-hour Room</h2>
            <p className="text-xs text-[var(--nook-text-muted)] flex items-center gap-1 mt-0.5">
              <Clock className="w-3 h-3" />
              Auto-deletes after 24 hours · You become Host
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--nook-surface-muted)] cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto nook-scroll p-5 sm:p-6 space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="room-name" className="font-semibold">
                Room name
              </label>
              <span className="font-mono-tabular text-[var(--nook-text-muted)]">{trimmedName.length}/32</span>
            </div>
            <input
              id="room-name"
              type="text"
              maxLength={32}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Late Night Sketchbook"
              className="w-full h-10 px-3.5 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)]"
              required
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="room-topic" className="font-semibold">
                Topic or vibe
              </label>
              <span className="font-mono-tabular text-[var(--nook-text-muted)]">{trimmedTopic.length}/80</span>
            </div>
            <input
              id="room-topic"
              type="text"
              maxLength={80}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Casual doodles, music & cozy check-ins"
              className="w-full h-10 px-3.5 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)]"
              required
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold">Icon</span>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {ROOM_ICONS.map((item) => {
                const active = icon === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setIcon(item.id)}
                    className={`h-11 rounded-xl flex flex-col items-center justify-center gap-0.5 border text-[10px] font-medium cursor-pointer transition-colors ${
                      active
                        ? 'bg-[var(--nook-primary-soft)] border-[var(--nook-primary)] text-[var(--nook-primary)]'
                        : 'bg-[var(--nook-surface-muted)] border-transparent text-[var(--nook-text-muted)] hover:text-[var(--nook-text)]'
                    }`}
                  >
                    <RoomIcon icon={item.id} className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold">Accent color</span>
            <div className="flex items-center justify-between gap-2">
              {BADGE_THEMES.map((theme) => {
                const active = themeIndex === theme.index;
                return (
                  <button
                    key={theme.index}
                    type="button"
                    onClick={() => setThemeIndex(theme.index)}
                    className={`flex-1 h-9 rounded-xl flex items-center justify-center border cursor-pointer ${
                      active ? 'border-[var(--nook-text)] bg-[var(--nook-surface-muted)]' : 'border-transparent'
                    }`}
                    title={theme.name}
                    aria-label={theme.name}
                  >
                    <span
                      className={`w-5 h-5 rounded-full border-2 ${
                        active ? 'border-white ring-2 ring-[var(--nook-text)]' : 'border-white/70'
                      }`}
                      style={{ backgroundColor: theme.swatch }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <span className="block text-xs font-semibold">
              Do you want this to be a video chat as well?
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setVideoEnabled(false)}
                className={`h-10 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  !videoEnabled
                    ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] border-transparent'
                    : 'bg-[var(--nook-surface-muted)] border-[var(--nook-border)] text-[var(--nook-text)]'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Chat only
              </button>
              <button
                type="button"
                onClick={() => setVideoEnabled(true)}
                className={`h-10 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  videoEnabled
                    ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] border-transparent'
                    : 'bg-[var(--nook-surface-muted)] border-[var(--nook-border)] text-[var(--nook-text)]'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                Yes, enable video
              </button>
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] cursor-pointer select-none">
            <div className="flex items-center gap-2.5 min-w-0">
              <Bell className="w-4 h-4 text-[var(--nook-primary)] shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--nook-text)]">
                  Join &amp; leave chat alerts
                </p>
                <p className="text-[11px] text-[var(--nook-text-muted)]">
                  Notify in chat with user name when members join or leave
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={notifyJoinLeave}
              onChange={(e) => setNotifyJoinLeave(e.target.checked)}
              className="w-4 h-4 rounded accent-[var(--nook-primary)] shrink-0 cursor-pointer"
            />
          </label>

          {error ? (
            <div className="rounded-xl px-3 py-2 bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-300">
              {error}
            </div>
          ) : null}
          </div>

          <div className="flex items-center justify-end gap-2 px-5 sm:px-6 py-3.5 border-t border-[var(--nook-border)] bg-[var(--nook-surface)] shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[var(--nook-border)] text-sm font-medium hover:bg-[var(--nook-surface-muted)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-sm font-semibold hover:opacity-95 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Creating…' : 'Create & Enter Room'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
