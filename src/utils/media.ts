export async function compressImageFile(
  file: Blob,
  maxDimension: number = 480,
  quality: number = 0.78,
  maxLength: number = 220000
): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image format'));
    el.src = dataUrl;
  });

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
  return result;
}

export async function fileToBoundedVideoDataUrl(
  file: Blob,
  maxBytes: number = 500000
): Promise<{ dataUrl: string; durationSec: number }> {
  const objectUrl = URL.createObjectURL(file);
  let durationSec = 5;
  try {
    durationSec = await new Promise<number>((resolve, reject) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.onloadedmetadata = () => {
        const d = Number.isFinite(video.duration) ? Math.round(video.duration) : 5;
        resolve(d);
      };
      video.onerror = () => reject(new Error('Could not read video metadata'));
      video.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  if (durationSec > 10) {
    throw new Error('Video clips are limited to 10 seconds maximum.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read video clip'));
    reader.readAsDataURL(file);
  });

  if (dataUrl.length > maxBytes * 1.45) {
    throw new Error('Video clip is too large to send (keep under ~500KB / 10s). Try recording a quick camera clip in-app.');
  }

  return { dataUrl, durationSec: Math.max(1, Math.min(10, durationSec)) };
}
