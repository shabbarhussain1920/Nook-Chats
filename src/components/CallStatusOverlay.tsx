import React from 'react';
import { Maximize2, Mic, MicOff, Minimize2, Video, VideoOff, Volume2 } from 'lucide-react';

/**
 * Animated equalizer wave bars that move continuously while a participant is speaking.
 */
export const SpeakingWaveBars: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span className={`inline-flex items-end gap-[2px] h-3.5 ${className}`} aria-hidden="true">
    <span className="w-[2.5px] h-3.5 rounded-full bg-current animate-speak-eq-1" />
    <span className="w-[2.5px] h-3.5 rounded-full bg-current animate-speak-eq-2" />
    <span className="w-[2.5px] h-3.5 rounded-full bg-current animate-speak-eq-3" />
    <span className="w-[2.5px] h-3.5 rounded-full bg-current animate-speak-eq-4" />
  </span>
);

/**
 * Animated moving speaker icon with expanding pulse ripple to clearly indicate who is speaking.
 */
export const SpeakingMovingIcon: React.FC<{ size?: 'sm' | 'md'; className?: string }> = ({
  size = 'sm',
  className = '',
}) => {
  const outerSize = size === 'md' ? 'w-7 h-7' : 'w-5 h-5';
  const iconSize = size === 'md' ? 'w-3.5 h-3.5' : 'w-3 h-3';
  return (
    <span
      className={`relative inline-flex items-center justify-center rounded-full bg-emerald-500 text-white shrink-0 ${outerSize} ${className}`}
      aria-hidden="true"
    >
      <span className="absolute inset-0 rounded-full bg-emerald-400 animate-speak-ripple" />
      <Volume2 className={`relative z-10 animate-speak-icon ${iconSize}`} />
    </span>
  );
};

interface VideoTileStatusOverlayProps {
  name: string;
  micMuted: boolean;
  isSpeaking: boolean;
  showVideoStatus?: boolean;
  videoOpen?: boolean;
  enlarged?: boolean;
  compact?: boolean;
}

/**
 * Shared overlay rendered on video/call windows showing:
 * - Top-left: animated moving speaker icon + dancing equalizer bars when speaking
 * - Top-right: live Mic (muted/unmuted/speaking) icon, Video (open/closed) icon, and Enlarge/Minimize affordance
 * - Bottom-left: participant name with live moving equalizer wave & Muted/Speaking state
 */
export const VideoTileStatusOverlay: React.FC<VideoTileStatusOverlayProps> = ({
  name,
  micMuted,
  isSpeaking,
  showVideoStatus = true,
  videoOpen = true,
  enlarged = false,
  compact = false,
}) => {
  const speakingActive = isSpeaking && !micMuted;

  return (
    <>
      {/* Top-left prominent moving speaking icon badge so anyone instantly sees who is speaking */}
      {speakingActive ? (
        <div
          className="absolute top-2 left-2 z-10 inline-flex items-center gap-1.5 pl-1 pr-2.5 h-7 rounded-full bg-emerald-600/95 text-white text-[11px] font-semibold shadow-md backdrop-blur-xs pointer-events-none"
          title={`${name} is speaking`}
        >
          <SpeakingMovingIcon size="sm" />
          <SpeakingWaveBars className="text-white" />
          {!compact ? <span>Speaking</span> : null}
        </div>
      ) : null}

      {/* Top-right status icon bar: Mic + Video Open/Closed + Enlarge hint */}
      <div className="absolute top-2 right-2 z-10 flex items-center gap-1.5 pointer-events-none">
        <span
          className={`relative inline-flex items-center justify-center w-7 h-7 rounded-full backdrop-blur-xs shadow-sm ${
            micMuted
              ? 'bg-red-600/90 text-white'
              : speakingActive
              ? 'bg-emerald-600/95 text-white'
              : 'bg-black/65 text-emerald-300'
          }`}
          title={micMuted ? 'Microphone muted' : speakingActive ? 'Speaking' : 'Microphone on'}
        >
          {speakingActive ? (
            <span className="absolute inset-0 rounded-full bg-emerald-400 animate-speak-ripple" />
          ) : null}
          {micMuted ? (
            <MicOff className="relative z-10 w-3.5 h-3.5" />
          ) : (
            <Mic className={`relative z-10 w-3.5 h-3.5 ${speakingActive ? 'animate-speak-icon' : ''}`} />
          )}
        </span>

        {showVideoStatus ? (
          <span
            className={`inline-flex items-center justify-center w-7 h-7 rounded-full backdrop-blur-xs shadow-sm ${
              videoOpen ? 'bg-black/65 text-sky-300' : 'bg-red-600/90 text-white'
            }`}
            title={videoOpen ? 'Video open' : 'Video closed'}
          >
            {videoOpen ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
          </span>
        ) : null}

        <span
          className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-black/60 text-white/90 backdrop-blur-xs shadow-sm"
          title={enlarged ? 'Minimize video window' : 'Click to enlarge video window'}
        >
          {enlarged ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </span>
      </div>

      {/* Bottom-left identity + live audio state label with moving wave icon */}
      <div
        className={`absolute bottom-2 left-2 z-10 flex items-center gap-1.5 max-w-[88%] px-2.5 py-1 rounded-full backdrop-blur-xs text-white text-[11px] font-medium pointer-events-none ${
          speakingActive ? 'bg-emerald-700/90 ring-1 ring-emerald-300/60' : 'bg-black/70'
        }`}
      >
        {speakingActive ? <SpeakingWaveBars className="text-emerald-200 shrink-0" /> : null}
        <span className="truncate">{name}</span>
        {micMuted ? (
          <span className="text-[10px] text-red-300 font-semibold shrink-0">· Muted</span>
        ) : speakingActive ? (
          <span className="text-[10px] text-emerald-200 font-semibold shrink-0">· Speaking</span>
        ) : null}
      </div>
    </>
  );
};
