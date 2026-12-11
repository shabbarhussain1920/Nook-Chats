export type MediaUploadStage = 'preparing' | 'compressing' | 'uploading';
export type MediaProgressCallback = (percent: number, stage: MediaUploadStage) => void;

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function compressImageFile(
  file: Blob,
  maxDimension: number = 480,
  quality: number = 0.78,
  maxLength: number = 220000,
  onProgress?: MediaProgressCallback,
  signal?: AbortSignal
): Promise<string> {
  if (signal?.aborted) throw new Error('Upload cancelled.');
  onProgress?.(12, 'preparing');

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  if (signal?.aborted) throw new Error('Upload cancelled.');
  onProgress?.(38, 'compressing');

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image format'));
    el.src = dataUrl;
  });

  if (signal?.aborted) throw new Error('Upload cancelled.');
  onProgress?.(62, 'compressing');

  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  ctx.drawImage(img, 0, 0, width, height);

  let q = quality;
  let result = canvas.toDataURL('image/jpeg', q);
  while (result.length > maxLength && q > 0.35) {
    q -= 0.1;
    result = canvas.toDataURL('image/jpeg', q);
  }
  if (signal?.aborted) throw new Error('Upload cancelled.');
  onProgress?.(82, 'uploading');
  return result;
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read media file'));
    reader.readAsDataURL(blob);
  });
}

async function readVideoMetadata(
  file: File
): Promise<{ durationSec: number; width: number; height: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise((resolve) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      const timer = window.setTimeout(() => {
        resolve({ durationSec: 5, width: 360, height: 640 });
      }, 3500);
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        const dur = Number.isFinite(video.duration) && video.duration > 0
          ? Math.min(300, Math.max(1, Math.round(video.duration)))
          : 5;
        resolve({
          durationSec: dur,
          width: video.videoWidth || 360,
          height: video.videoHeight || 640,
        });
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        resolve({ durationSec: 5, width: 360, height: 640 });
      };
      video.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function tryTranscodeVideoToSmallBlob(
  file: File,
  maxSeconds: number = 10,
  onProgress?: MediaProgressCallback,
  signal?: AbortSignal
): Promise<{ blob: Blob; durationSec: number } | null> {
  if (signal?.aborted) throw new Error('Upload cancelled.');
  if (typeof MediaRecorder === 'undefined') return null;
  const mimeCandidates = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
  if (!mimeType) return null;

  const objectUrl = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.src = objectUrl;
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';

    await new Promise<void>((resolve, reject) => {
      const t = window.setTimeout(() => reject(new Error('Video load timed out')), 4000);
      video.onloadedmetadata = () => {
        window.clearTimeout(t);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(t);
        reject(new Error('Video unsupported'));
      };
    });

    if (signal?.aborted) throw new Error('Upload cancelled.');

    const maxDim = 360;
    const vw = video.videoWidth || 360;
    const vh = video.videoHeight || 240;
    const scale = Math.min(1, maxDim / Math.max(vw, vh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(160, Math.round(vw * scale));
    canvas.height = Math.max(120, Math.round(vh * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof canvas.captureStream !== 'function') return null;

    const canvasStream = canvas.captureStream(18);
    // Attach audio tracks if browser supports captureStream on <video>
    const videoElAny = video as HTMLVideoElement & {
      captureStream?: () => MediaStream;
      mozCaptureStream?: () => MediaStream;
    };
    const mediaStream =
      typeof videoElAny.captureStream === 'function'
        ? videoElAny.captureStream()
        : typeof videoElAny.mozCaptureStream === 'function'
        ? videoElAny.mozCaptureStream()
        : null;
    if (mediaStream) {
      mediaStream.getAudioTracks().forEach((track) => canvasStream.addTrack(track));
    }

    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(canvasStream, {
      mimeType,
      videoBitsPerSecond: 260_000,
      audioBitsPerSecond: 48_000,
    });
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const targetDuration = Math.min(
      maxSeconds,
      Number.isFinite(video.duration) && video.duration > 0 ? video.duration : maxSeconds
    );

    const blob = await new Promise<Blob>((resolve, reject) => {
      let rafId = 0;
      let lastReportedPct = 15;
      let cancelled = false;

      const stopRecording = () => {
        window.cancelAnimationFrame(rafId);
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        video.pause();
      };

      const onAbort = () => {
        cancelled = true;
        stopRecording();
        reject(new Error('Upload cancelled.'));
      };
      if (signal) {
        if (signal.aborted) {
          onAbort();
          return;
        }
        signal.addEventListener('abort', onAbort, { once: true });
      }

      recorder.onstop = () => {
        if (signal) signal.removeEventListener('abort', onAbort);
        if (cancelled) return;
        resolve(new Blob(chunks, { type: mimeType.split(';')[0] }));
      };
      recorder.onerror = () => {
        if (signal) signal.removeEventListener('abort', onAbort);
        reject(new Error('Video compression failed'));
      };

      const startedAt = Date.now();
      onProgress?.(16, 'compressing');
      const draw = () => {
        if (cancelled) return;
        const elapsedSec = (Date.now() - startedAt) / 1000;
        const pct = Math.min(80, Math.max(16, Math.round(16 + (elapsedSec / Math.max(0.5, targetDuration)) * 64)));
        if (pct > lastReportedPct) {
          lastReportedPct = pct;
          onProgress?.(pct, 'compressing');
        }
        if (video.ended || elapsedSec >= targetDuration) {
          stopRecording();
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        rafId = window.requestAnimationFrame(draw);
      };

      video.onended = stopRecording;
      recorder.start(250);
      video
        .play()
        .then(() => {
          rafId = window.requestAnimationFrame(draw);
        })
        .catch(() => {
          if (signal) signal.removeEventListener('abort', onAbort);
          stopRecording();
          reject(new Error('Could not play video for compression'));
        });
    });

    return { blob, durationSec: Math.max(1, Math.round(targetDuration)) };
  } catch (err) {
    if (signal?.aborted) throw err;
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function prepareVideoFileForChat(
  file: File,
  maxDataUrlLength: number = 700000,
  onProgress?: MediaProgressCallback,
  signal?: AbortSignal
): Promise<{ dataUrl: string; durationSec: number }> {
  if (signal?.aborted) throw new Error('Upload cancelled.');
  onProgress?.(8, 'preparing');
  const meta = await readVideoMetadata(file);
  if (signal?.aborted) throw new Error('Upload cancelled.');

  // Fast native path: fits directly in Firestore document limit (~510KB raw -> ~680KB base64)
  if (file.size <= 515_000) {
    onProgress?.(45, 'uploading');
    const dataUrl = await readBlobAsDataUrl(file);
    if (signal?.aborted) throw new Error('Upload cancelled.');
    if (dataUrl.length <= maxDataUrlLength) {
      onProgress?.(82, 'uploading');
      return { dataUrl, durationSec: meta.durationSec };
    }
  }

  // Fallback compression for larger videos (when supported by browser)
  onProgress?.(14, 'compressing');
  const compressed = await tryTranscodeVideoToSmallBlob(file, 10, onProgress, signal);
  if (signal?.aborted) throw new Error('Upload cancelled.');
  if (compressed && compressed.blob.size > 0 && compressed.blob.size <= 520_000) {
    onProgress?.(84, 'uploading');
    const dataUrl = await readBlobAsDataUrl(compressed.blob);
    if (signal?.aborted) throw new Error('Upload cancelled.');
    if (dataUrl.length <= maxDataUrlLength) {
      return { dataUrl, durationSec: compressed.durationSec };
    }
  }

  throw new Error(
    'This video is too large for chat (max ~500 KB). Please select a shorter or smaller clip.'
  );
}

export function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // Ignore unsupported probe error
    }
  }
  return '';
}

export async function prepareAudioBlobForChat(
  blob: Blob,
  durationSec: number,
  maxDataUrlLength: number = 720000
): Promise<{ dataUrl: string; durationSec: number }> {
  if (!blob || blob.size === 0) {
    throw new Error('Recording was empty. Please speak and try again.');
  }
  const dataUrl = await readBlobAsDataUrl(blob);
  if (dataUrl.length > maxDataUrlLength) {
    throw new Error('Voice note is too long to send (max ~2 minutes). Please record a shorter clip.');
  }
  const clampedDuration = Math.min(300, Math.max(1, Math.round(durationSec)));
  return { dataUrl, durationSec: clampedDuration };
}

export function formatAudioClock(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds >= 0 ? Math.floor(seconds) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

