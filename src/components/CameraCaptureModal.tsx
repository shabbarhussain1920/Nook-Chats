import React, { useEffect, useRef, useState } from 'react';
import { Camera, RotateCcw, X } from 'lucide-react';
import { compressImageFile } from '../utils/media';

interface CameraCaptureModalProps {
  isOpen: boolean;
  mode?: 'photo';
  title?: string;
  onClose: () => void;
  onCapturePhoto?: (dataUrl: string) => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  isOpen,
  title,
  onClose,
  onCapturePhoto,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const startCamera = async () => {
    setError(null);
    setPreviewDataUrl(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access is not supported in this browser.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not access camera. Please check browser permissions.'
      );
    }
  };

  useEffect(() => {
    if (isOpen) {
      void startCamera();
    } else {
      stopStream();
    }
    return () => {
      stopStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const handleTakePhoto = async () => {
    if (!videoRef.current) return;
    setBusy(true);
    try {
      const v = videoRef.current;
      const canvas = document.createElement('canvas');
      const w = v.videoWidth || 480;
      const h = v.videoHeight || 360;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(v, 0, 0, w, h);
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
      if (!blob) throw new Error('Failed to capture frame');
      const compressed = await compressImageFile(blob, 480, 0.78, 220000);
      setPreviewDataUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to snap photo');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = () => {
    if (!previewDataUrl) return;
    if (onCapturePhoto) {
      onCapturePhoto(previewDataUrl);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--nook-border)]">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-[var(--nook-primary)]" />
            <h3 className="font-display font-bold text-base">
              {title || 'Take a Photo'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--nook-surface-muted)] cursor-pointer"
            aria-label="Close camera"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {error ? (
            <div className="rounded-2xl p-4 bg-red-500/10 border border-red-500/20 text-sm text-red-700 dark:text-red-300 space-y-2">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => void startCamera()}
                className="text-xs font-semibold underline cursor-pointer"
              >
                Try again
              </button>
            </div>
          ) : null}

          <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-black/90 flex items-center justify-center">
            {previewDataUrl ? (
              <img src={previewDataUrl} alt="Captured preview" className="w-full h-full object-cover" />
            ) : (
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover scale-x-[-1]" />
            )}
          </div>

          <div className="flex items-center justify-center gap-3">
            {previewDataUrl ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewDataUrl(null);
                    if (!streamRef.current) void startCamera();
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--nook-border)] text-sm font-medium hover:bg-[var(--nook-surface-muted)] cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Retake
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-sm font-semibold hover:opacity-95 cursor-pointer"
                >
                  Use Photo
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busy || Boolean(error)}
                onClick={() => void handleTakePhoto()}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-sm font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                Snap Photo
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
