import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Pause, Play } from 'lucide-react';
import { formatAudioClock } from '../utils/media';

interface VoiceMessageBubbleProps {
  messageId: string;
  audioUrl: string;
  durationSec?: number;
  isSelf: boolean;
}

const AUDIO_PLAY_EVENT = 'nook-voice-play';

function buildWaveformBars(seed: string, count: number = 26): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < count; i += 1) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    const norm = ((hash >>> 0) % 100) / 100;
    // Organic speech-like envelope (tapered slightly at ends)
    const edge = Math.sin(((i + 1) / (count + 1)) * Math.PI);
    const height = Math.round(28 + (norm * 56 + edge * 16));
    bars.push(Math.min(100, Math.max(24, height)));
  }
  return bars;
}

export const VoiceMessageBubble: React.FC<VoiceMessageBubbleProps> = ({
  messageId,
  audioUrl,
  durationSec = 0,
  isSelf,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(durationSec > 0 ? durationSec : 0);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5 | 2>(1);
  const [loadError, setLoadError] = useState(false);

  const bars = useMemo(() => buildWaveformBars(messageId, 26), [messageId]);

  // Pause this voice note when another voice note starts playing
  useEffect(() => {
    const handleOtherPlay = (ev: Event) => {
      const detail = (ev as CustomEvent<string>).detail;
      if (detail !== messageId && audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
        setIsPlaying(false);
      }
    };
    window.addEventListener(AUDIO_PLAY_EVENT, handleOtherPlay);
    return () => {
      window.removeEventListener(AUDIO_PLAY_EVENT, handleOtherPlay);
    };
  }, [messageId]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = playbackRate;
  }, [playbackRate]);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el || loadError) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
      return;
    }
    window.dispatchEvent(new CustomEvent<string>(AUDIO_PLAY_EVENT, { detail: messageId }));
    try {
      el.playbackRate = playbackRate;
      await el.play();
      setIsPlaying(true);
    } catch {
      setLoadError(true);
    }
  };

  const handleSeek = (ratio: number) => {
    const el = audioRef.current;
    const dur =
      el && Number.isFinite(el.duration) && el.duration > 0 ? el.duration : totalDuration;
    if (!el || !dur) return;
    const target = Math.max(0, Math.min(dur, ratio * dur));
    el.currentTime = target;
    setCurrentTime(target);
  };

  const cycleRate = () => {
    setPlaybackRate((prev) => (prev === 1 ? 1.5 : prev === 1.5 ? 2 : 1));
  };

  const progressRatio = totalDuration > 0 ? Math.min(1, currentTime / totalDuration) : 0;
  const displayClock = isPlaying || currentTime > 0 ? currentTime : totalDuration;

  return (
    <div className="flex items-center gap-2.5 min-w-[220px] sm:min-w-[260px] max-w-[300px] py-0.5">
      <audio
        ref={audioRef}
        src={audioUrl}
        preload="metadata"
        playsInline
        onLoadedMetadata={(e) => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur) && dur > 0) {
            setTotalDuration(dur);
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
          if (audioRef.current) {
            audioRef.current.currentTime = 0;
          }
        }}
        onPause={() => setIsPlaying(false)}
        onError={() => {
          setIsPlaying(false);
          setLoadError(true);
        }}
      />

      <button
        type="button"
        onClick={() => void togglePlay()}
        disabled={loadError}
        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer disabled:opacity-50 ${
          isSelf
            ? 'bg-white/20 hover:bg-white/30 text-[var(--nook-primary-fg)]'
            : 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] hover:opacity-95'
        }`}
        aria-label={isPlaying ? 'Pause voice message' : 'Play voice message'}
        title={isPlaying ? 'Pause' : 'Play voice message'}
      >
        {isPlaying ? (
          <Pause className="w-4 h-4 fill-current" />
        ) : (
          <Play className="w-4 h-4 fill-current ml-0.5" />
        )}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        {/* Scrubbable Waveform */}
        <div
          role="slider"
          tabIndex={0}
          aria-label="Voice message progress"
          aria-valuemin={0}
          aria-valuemax={Math.round(totalDuration || 1)}
          aria-valuenow={Math.round(currentTime)}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            handleSeek(ratio);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') handleSeek(Math.min(1, progressRatio + 0.1));
            if (e.key === 'ArrowLeft') handleSeek(Math.max(0, progressRatio - 0.1));
          }}
          className="h-7 flex items-center gap-[2.5px] cursor-pointer select-none"
        >
          {bars.map((height, idx) => {
            const filled = (idx + 0.5) / bars.length <= progressRatio;
            return (
              <span
                key={idx}
                className={`flex-1 rounded-full transition-colors ${
                  filled
                    ? isSelf
                      ? 'bg-[var(--nook-primary-fg)]'
                      : 'bg-[var(--nook-primary)]'
                    : isSelf
                    ? 'bg-white/35'
                    : 'bg-[var(--nook-text-muted)]/35'
                }`}
                style={{ height: `${height}%` }}
              />
            );
          })}
        </div>

        {/* Bottom row: Duration + Speed Toggle */}
        <div className="flex items-center justify-between gap-2 text-[11px] leading-none">
          <span
            className={`inline-flex items-center gap-1 font-mono-tabular ${
              isSelf ? 'opacity-85' : 'text-[var(--nook-text-muted)]'
            }`}
          >
            <Mic className="w-3 h-3 shrink-0" />
            {loadError ? 'Audio unavailable' : formatAudioClock(displayClock)}
          </span>

          {!loadError ? (
            <button
              type="button"
              onClick={cycleRate}
              className={`px-1.5 py-0.5 rounded-md font-mono-tabular text-[10px] font-bold transition-colors cursor-pointer ${
                isSelf
                  ? 'bg-white/20 hover:bg-white/30 text-[var(--nook-primary-fg)]'
                  : 'bg-[var(--nook-surface-muted)] hover:bg-[var(--nook-border)] text-[var(--nook-text)]'
              }`}
              title="Playback speed"
            >
              {playbackRate}×
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
};
