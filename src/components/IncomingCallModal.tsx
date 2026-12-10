import React from 'react';
import { Phone, PhoneIncoming, PhoneOff, Video, Volume2, VolumeX } from 'lucide-react';
import { Avatar } from './Avatar';

export interface IncomingCallAlert {
  kind?: 'direct' | 'friendCall';
  chatId: string;
  callId: string;
  callerUid: string;
  callerName: string;
  callerThemeIndex: number;
  callerPhoto?: string;
  mode: 'audio' | 'video';
  invitedCount?: number;
}

interface IncomingCallModalProps {
  incomingCall: IncomingCallAlert | null;
  ringtoneMuted: boolean;
  onToggleRingtoneMute: () => void;
  onAnswer: (answerWithVideo: boolean) => void;
  onDecline: () => void;
}

export const IncomingCallModal: React.FC<IncomingCallModalProps> = ({
  incomingCall,
  ringtoneMuted,
  onToggleRingtoneMute,
  onAnswer,
  onDecline,
}) => {
  if (!incomingCall) return null;

  const isVideo = incomingCall.mode === 'video';
  const isFriendGroup = incomingCall.kind === 'friendCall';

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Incoming ${isVideo ? 'video' : 'voice'} call from ${incomingCall.callerName}`}
    >
      <div className="w-full max-w-sm rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--nook-border)] bg-[var(--nook-primary-soft)]/50">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--nook-primary)]">
            <PhoneIncoming className="w-4 h-4 animate-bounce" />
            <span>
              {isFriendGroup
                ? isVideo
                  ? 'Friends Video Call Invite'
                  : 'Friends Voice Call Invite'
                : isVideo
                ? 'Incoming 1-to-1 Video Call'
                : 'Incoming 1-to-1 Voice Call'}
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleRingtoneMute}
            className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--nook-surface)] border border-[var(--nook-border)] text-[var(--nook-text-muted)] hover:text-[var(--nook-text)] cursor-pointer"
            title={ringtoneMuted ? 'Unmute ringtone' : 'Mute ringtone'}
            aria-label={ringtoneMuted ? 'Unmute ringtone' : 'Mute ringtone'}
          >
            {ringtoneMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>

        <div className="p-6 flex flex-col items-center text-center space-y-4">
          <div className="relative">
            <span className="absolute -inset-2 rounded-full bg-[var(--nook-primary)]/25 animate-ping" />
            <div className="relative rounded-full ring-4 ring-[var(--nook-primary)]/35">
              <Avatar
                name={incomingCall.callerName}
                themeIndex={incomingCall.callerThemeIndex}
                photoDataUrl={incomingCall.callerPhoto}
                size="xl"
              />
            </div>
          </div>

          <div className="space-y-1">
            <h3 className="font-display font-bold text-xl leading-tight">
              {incomingCall.callerName}
            </h3>
            <p className="text-xs text-[var(--nook-text-muted)]">
              {isFriendGroup
                ? `invited you to a friends ${isVideo ? 'video' : 'voice'} call${
                    incomingCall.invitedCount ? ` (${incomingCall.invitedCount} friends)` : ''
                  }`
                : isVideo
                ? 'is video calling you — join with video or audio only'
                : 'is voice calling you on Nook'}
            </p>
          </div>

          <div className="w-full space-y-2 pt-2">
            {isVideo ? (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onAnswer(true)}
                  className="h-11 px-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Video className="w-4 h-4 shrink-0" />
                  <span>Join Video</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAnswer(false)}
                  className="h-11 px-3 rounded-2xl bg-[var(--nook-primary)] hover:opacity-95 text-[var(--nook-primary-fg)] text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Phone className="w-4 h-4 shrink-0" />
                  <span>Audio Only</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onAnswer(false)}
                className="w-full h-11 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                <Phone className="w-4 h-4" />
                <span>Answer Voice Call</span>
              </button>
            )}

            <button
              type="button"
              onClick={onDecline}
              className="w-full h-10 px-4 rounded-2xl bg-red-600/10 hover:bg-red-600/20 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
              <span>Decline</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
