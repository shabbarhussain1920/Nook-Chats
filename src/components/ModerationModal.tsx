import React, { useEffect, useState } from 'react';
import { CheckCircle2, ShieldAlert, Trash2, VolumeX, X } from 'lucide-react';
import { ContentReport, Room, RoomMute } from '../types/nook';
import { formatRemainingTime } from '../utils/names';

interface ModerationModalProps {
  isOpen: boolean;
  reports: ContentReport[];
  mutes: RoomMute[];
  rooms: Room[];
  onClose: () => void;
  onDeleteReportedMessage: (report: ContentReport) => Promise<void>;
  onMuteReportedAuthor: (report: ContentReport, minutes: number) => Promise<void>;
  onResolveReport: (report: ContentReport, status: 'resolved' | 'dismissed') => Promise<void>;
  onUnmuteUser: (mute: RoomMute) => Promise<void>;
}

export const ModerationModal: React.FC<ModerationModalProps> = ({
  isOpen,
  reports,
  mutes,
  rooms,
  onClose,
  onDeleteReportedMessage,
  onMuteReportedAuthor,
  onResolveReport,
  onUnmuteUser,
}) => {
  const [tab, setTab] = useState<'reports' | 'mutes'>('reports');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isOpen]);

  if (!isOpen) return null;

  const openReports = reports.filter((r) => r.status === 'open');
  const pastReports = reports.filter((r) => r.status !== 'open');
  const activeMutes = mutes.filter(
    (m) => m.mutedUntil?.toMillis && m.mutedUntil.toMillis() > nowMs
  );

  const getRoomName = (roomId: string) =>
    rooms.find((r) => r.id === roomId)?.name || roomId;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
      <div className="w-full max-w-2xl max-h-[86dvh] flex flex-col rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--nook-border)]">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-[var(--nook-primary)]" />
            <h2 className="font-display font-bold text-lg">Moderation Center</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--nook-surface-muted)] cursor-pointer"
            aria-label="Close moderation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 pt-3 pb-2 border-b border-[var(--nook-border)] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
              tab === 'reports'
                ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)]'
                : 'bg-[var(--nook-surface-muted)] text-[var(--nook-text-muted)]'
            }`}
          >
            Reports Queue ({openReports.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('mutes')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
              tab === 'mutes'
                ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)]'
                : 'bg-[var(--nook-surface-muted)] text-[var(--nook-text-muted)]'
            }`}
          >
            Muted Guests ({activeMutes.length})
          </button>
        </div>

        <div className="p-6 overflow-y-auto nook-scroll flex-1 space-y-4">
          {tab === 'reports' && (
            <>
              {openReports.length === 0 ? (
                <div className="rounded-2xl p-6 bg-[var(--nook-surface-muted)] text-center space-y-1.5">
                  <CheckCircle2 className="w-7 h-7 mx-auto text-emerald-600" />
                  <p className="text-sm font-semibold">All caught up</p>
                  <p className="text-xs text-[var(--nook-text-muted)]">
                    No open flagged reports right now.
                  </p>
                </div>
              ) : (
                openReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="rounded-2xl p-4 bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="text-xs space-y-0.5">
                        <p className="font-bold text-sm">
                          {rep.reportedName} <span className="font-normal text-[var(--nook-text-muted)]">in {getRoomName(rep.roomId)}</span>
                        </p>
                        <p className="text-[var(--nook-text-muted)]">
                          Reported by <strong className="text-[var(--nook-text)]">{rep.reporterName}</strong> · Reason:{' '}
                          <span className="text-red-600 dark:text-red-400 font-semibold">{rep.reason}</span>
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-red-500/15 text-red-700 dark:text-red-300 text-[10px] font-bold uppercase">
                        Open
                      </span>
                    </div>

                    {rep.messageSnippet ? (
                      <div className="rounded-xl p-2.5 bg-[var(--nook-surface)] border border-[var(--nook-border)] text-xs text-[var(--nook-text)]">
                        “{rep.messageSnippet}”
                      </div>
                    ) : null}

                    {rep.details ? (
                      <p className="text-xs text-[var(--nook-text-muted)]">Note: {rep.details}</p>
                    ) : null}

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        disabled={busyId === rep.id}
                        onClick={async () => {
                          setBusyId(rep.id);
                          try {
                            await onDeleteReportedMessage(rep);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete message
                      </button>
                      <button
                        type="button"
                        disabled={busyId === rep.id}
                        onClick={async () => {
                          setBusyId(rep.id);
                          try {
                            await onMuteReportedAuthor(rep, 15);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <VolumeX className="w-3.5 h-3.5" />
                        Mute author (15m)
                      </button>
                      <button
                        type="button"
                        disabled={busyId === rep.id}
                        onClick={async () => {
                          setBusyId(rep.id);
                          try {
                            await onResolveReport(rep, 'resolved');
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs font-semibold cursor-pointer"
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === rep.id}
                        onClick={async () => {
                          setBusyId(rep.id);
                          try {
                            await onResolveReport(rep, 'dismissed');
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl border border-[var(--nook-border)] text-xs font-semibold cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))
              )}

              {pastReports.length > 0 ? (
                <div className="space-y-2 pt-3 border-t border-[var(--nook-border)]">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--nook-text-muted)]">
                    Recent History ({pastReports.length})
                  </p>
                  {pastReports.slice(0, 8).map((rep) => (
                    <div
                      key={rep.id}
                      className="rounded-xl p-3 bg-[var(--nook-surface-muted)] flex items-center justify-between gap-2 text-xs opacity-75"
                    >
                      <span className="truncate">
                        <strong>{rep.reportedName}</strong> · {rep.reason}
                      </span>
                      <span className="capitalize font-semibold">{rep.status}</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </>
          )}

          {tab === 'mutes' && (
            <div className="space-y-2.5">
              {activeMutes.length === 0 ? (
                <div className="rounded-2xl p-6 bg-[var(--nook-surface-muted)] text-center space-y-1.5">
                  <VolumeX className="w-7 h-7 mx-auto text-[var(--nook-text-muted)]" />
                  <p className="text-sm font-semibold">No active mutes</p>
                  <p className="text-xs text-[var(--nook-text-muted)]">
                    Temporarily muted guests appear here with live countdown timers.
                  </p>
                </div>
              ) : (
                activeMutes.map((mute) => (
                  <div
                    key={`${mute.roomId}_${mute.uid}`}
                    className="rounded-2xl p-3.5 bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {mute.mutedGuestName}{' '}
                        <span className="text-xs font-normal text-[var(--nook-text-muted)]">
                          in {getRoomName(mute.roomId)}
                        </span>
                      </p>
                      <p className="text-xs text-[var(--nook-text-muted)]">
                        {mute.reason || 'No reason provided'} ·{' '}
                        <span className="font-mono-tabular font-semibold text-amber-600 dark:text-amber-400">
                          {formatRemainingTime(mute.mutedUntil.toMillis(), nowMs)} left
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onUnmuteUser(mute)}
                      className="px-3 py-1.5 rounded-xl bg-[var(--nook-surface)] border border-[var(--nook-border)] text-xs font-semibold hover:opacity-85 cursor-pointer shrink-0"
                    >
                      Unmute
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
