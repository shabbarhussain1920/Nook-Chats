import { useEffect, useState } from 'react';

/**
 * Monitors a local or remote MediaStream using the Web Audio API and returns
 * true whenever audible speech is detected (with a short hold window to avoid flicker).
 * Uses zero network or Firestore writes.
 */
export function useSpeakingDetector(
  stream: MediaStream | null | undefined,
  muted: boolean
): boolean {
  const [isSpeaking, setIsSpeaking] = useState(false);

  const audioTrackId =
    stream
      ?.getAudioTracks()
      .find((t) => t.readyState === 'live')?.id || '';

  useEffect(() => {
    if (!stream || muted || !audioTrackId) {
      setIsSpeaking(false);
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      setIsSpeaking(false);
      return;
    }

    let ctx: AudioContext | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let analyser: AnalyserNode | null = null;
    let timerId: number | null = null;
    let lastSpokeAt = 0;

    try {
      ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      source = ctx.createMediaStreamSource(stream);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.5;
      source.connect(analyser);

      const data = new Uint8Array(analyser.fftSize);

      timerId = window.setInterval(() => {
        if (!analyser) return;
        if (ctx && ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        const liveAudio = stream.getAudioTracks().some((t) => t.readyState === 'live' && t.enabled);
        if (!liveAudio) {
          setIsSpeaking(false);
          return;
        }
        analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i += 1) {
          const norm = (data[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / data.length);
        const now = Date.now();
        if (rms > 0.022) {
          lastSpokeAt = now;
          setIsSpeaking(true);
        } else if (now - lastSpokeAt > 420) {
          setIsSpeaking(false);
        }
      }, 100);
    } catch {
      setIsSpeaking(false);
    }

    return () => {
      if (timerId !== null) window.clearInterval(timerId);
      try {
        source?.disconnect();
      } catch {
        // Ignore disconnect error
      }
      if (ctx) {
        void ctx.close().catch(() => {});
      }
      setIsSpeaking(false);
    };
  }, [stream, muted, audioTrackId]);

  return isSpeaking;
}
