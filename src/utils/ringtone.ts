// Web Audio API ringtone & call chime generator (zero external audio dependencies)

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

export function unlockRingtoneAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

function playToneBurst(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain = 0.14
): void {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/**
 * Starts a repeating warm messenger ringtone + mobile vibration.
 * Returns a stop() cleanup callback.
 */
export function startIncomingRingtone(): () => void {
  let stopped = false;

  const playCycle = () => {
    if (stopped) return;
    const ctx = getAudioContext();
    if (ctx) {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      // Pleasant rising harmonic double-chime (E5 - G#5 - B5, then repeat softly)
      playToneBurst(ctx, 659.25, 0.0, 0.22, 0.13);
      playToneBurst(ctx, 830.61, 0.14, 0.24, 0.14);
      playToneBurst(ctx, 987.77, 0.28, 0.34, 0.15);

      playToneBurst(ctx, 659.25, 0.72, 0.22, 0.11);
      playToneBurst(ctx, 830.61, 0.86, 0.24, 0.12);
      playToneBurst(ctx, 987.77, 1.0, 0.36, 0.13);
    }

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([240, 120, 240]);
      } catch {
        // Ignore vibration restrictions
      }
    }
  };

  playCycle();
  const intervalId = window.setInterval(playCycle, 2400);

  return () => {
    stopped = true;
    window.clearInterval(intervalId);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(0);
      } catch {
        // Ignore
      }
    }
  };
}

export function playCallConnectedChime(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
  playToneBurst(ctx, 587.33, 0.0, 0.14, 0.1);
  playToneBurst(ctx, 880.0, 0.11, 0.22, 0.11);
}
