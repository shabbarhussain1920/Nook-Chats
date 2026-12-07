import React, { useRef, useState } from 'react';
import { ImagePlus, Plus, Smile, Sparkles, Trash2, X } from 'lucide-react';
import { BUILTIN_GIFS, BUILTIN_STICKERS } from '../constants/rooms';
import { BADGE_THEMES } from '../constants/themes';
import { CustomSticker, StickerKind, StickerPayload, StickerShape } from '../types/nook';
import { compressImageFile } from '../utils/media';

interface StickersGifsModalProps {
  isOpen: boolean;
  customStickers: CustomSticker[];
  onClose: () => void;
  onSendGif: (gifId: string) => void;
  onSendSticker: (sticker: StickerPayload) => void;
  onCreateCustomSticker: (data: {
    kind: StickerKind;
    shape: StickerShape;
    label: string;
    colorHex: string;
    imageDataUrl?: string;
  }) => Promise<void>;
  onDeleteCustomSticker: (id: string) => Promise<void>;
}

export const StickerGraphic: React.FC<{ sticker: StickerPayload; size?: 'sm' | 'lg' }> = ({
  sticker,
  size = 'lg',
}) => {
  const isSmall = size === 'sm';
  const shapeClass =
    sticker.shape === 'round'
      ? 'rounded-full aspect-square'
      : sticker.shape === 'pill'
      ? 'rounded-full px-4'
      : 'rounded-2xl px-3.5';

  if (sticker.kind === 'photo' && sticker.imageDataUrl) {
    return (
      <div
        className={`relative overflow-hidden border-2 border-white/80 shadow-sm inline-flex items-center justify-center bg-[var(--nook-surface-muted)] ${
          sticker.shape === 'round'
            ? 'rounded-full'
            : sticker.shape === 'pill'
            ? 'rounded-full aspect-[16/10]'
            : 'rounded-2xl'
        } ${isSmall ? 'w-14 h-14' : 'w-28 h-28'}`}
      >
        <img
          src={sticker.imageDataUrl}
          alt={sticker.label || 'Photo sticker'}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
        {sticker.label ? (
          <span
            className="absolute bottom-1 inset-x-1 text-center text-[10px] font-bold text-white px-1.5 py-0.5 rounded-full truncate"
            style={{ backgroundColor: sticker.colorHex || 'rgba(0,0,0,0.65)' }}
          >
            {sticker.label}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center justify-center font-display font-bold text-white shadow-sm select-none ${shapeClass} ${
        isSmall ? 'min-w-[64px] h-10 text-xs' : 'min-w-[96px] min-h-[52px] py-2.5 text-sm'
      }`}
      style={{ backgroundColor: sticker.colorHex || '#C85A32' }}
    >
      <span className="truncate max-w-[140px]">{sticker.label || 'Nook'}</span>
    </div>
  );
};

export const StickersGifsModal: React.FC<StickersGifsModalProps> = ({
  isOpen,
  customStickers,
  onClose,
  onSendGif,
  onSendSticker,
  onCreateCustomSticker,
  onDeleteCustomSticker,
}) => {
  const [tab, setTab] = useState<'gifs' | 'stickers' | 'create'>('gifs');
  const [kind, setKind] = useState<StickerKind>('badge');
  const [shape, setShape] = useState<StickerShape>('pill');
  const [label, setLabel] = useState('');
  const [colorHex, setColorHex] = useState(BADGE_THEMES[0].swatch);
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 300, 0.76, 150000);
      setImageDataUrl(compressed);
    } catch {
      setError('Could not process image file.');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = label.trim();
    if (kind === 'badge' && trimmed.length < 1) {
      setError('Enter a short sticker label.');
      return;
    }
    if (kind === 'photo' && !imageDataUrl) {
      setError('Upload a photo for your photo sticker.');
      return;
    }
    setCreating(true);
    try {
      await onCreateCustomSticker({
        kind,
        shape,
        label: trimmed.slice(0, 24),
        colorHex,
        imageDataUrl: kind === 'photo' ? imageDataUrl : undefined,
      });
      setLabel('');
      setImageDataUrl('');
      setTab('stickers');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save custom sticker.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
      <div className="w-full max-w-lg max-h-[86dvh] flex flex-col rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--nook-border)]">
          <div className="flex items-center gap-2">
            <Smile className="w-5 h-5 text-[var(--nook-primary)]" />
            <h2 className="font-display font-bold text-base">GIFs & Stickers</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--nook-surface-muted)] cursor-pointer"
            aria-label="Close picker"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-3 pb-2 border-b border-[var(--nook-border)] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('gifs')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
              tab === 'gifs'
                ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)]'
                : 'bg-[var(--nook-surface-muted)] text-[var(--nook-text-muted)]'
            }`}
          >
            Animated GIFs (10)
          </button>
          <button
            type="button"
            onClick={() => setTab('stickers')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
              tab === 'stickers'
                ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)]'
                : 'bg-[var(--nook-surface-muted)] text-[var(--nook-text-muted)]'
            }`}
          >
            Stickers ({BUILTIN_STICKERS.length + customStickers.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('create')}
            className={`inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
              tab === 'create'
                ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)]'
                : 'bg-[var(--nook-surface-muted)] text-[var(--nook-text-muted)]'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            Custom
          </button>
        </div>

        <div className="p-5 overflow-y-auto nook-scroll flex-1">
          {tab === 'gifs' && (
            <div className="grid grid-cols-2 gap-3">
              {BUILTIN_GIFS.map((gif) => (
                <button
                  key={gif.id}
                  type="button"
                  onClick={() => {
                    onSendGif(gif.id);
                    onClose();
                  }}
                  className="group rounded-2xl p-4 text-white text-left flex flex-col justify-between h-28 shadow-xs hover:scale-[1.02] transition-transform cursor-pointer"
                  style={{
                    background: `linear-gradient(135deg, ${gif.bgFrom}, ${gif.bgTo})`,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-3xl inline-block ${
                        gif.animation === 'wave'
                          ? 'animate-gif-wave'
                          : gif.animation === 'float'
                          ? 'animate-gif-float'
                          : 'animate-pulse'
                      }`}
                    >
                      {gif.emoji}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-black/25">
                      GIF
                    </span>
                  </div>
                  <div>
                    <p className="font-display font-bold text-sm leading-tight">{gif.caption}</p>
                    <p className="text-[11px] opacity-85">{gif.label}</p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {tab === 'stickers' && (
            <div className="space-y-5">
              {customStickers.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-[var(--nook-text-muted)]">
                    <span className="font-semibold">Your 24h Custom Stickers</span>
                    <Sparkles className="w-3.5 h-3.5 text-[var(--nook-primary)]" />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {customStickers.map((stk) => (
                      <div
                        key={stk.id}
                        className="relative rounded-2xl p-3 bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] flex items-center justify-center group"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSendSticker({
                              id: stk.id,
                              kind: stk.kind,
                              shape: stk.shape,
                              label: stk.label,
                              colorHex: stk.colorHex,
                              imageDataUrl: stk.imageDataUrl,
                            });
                            onClose();
                          }}
                          className="cursor-pointer hover:scale-105 transition-transform"
                        >
                          <StickerGraphic sticker={stk} size="sm" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteCustomSticker(stk.id)}
                          className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/50 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity cursor-pointer"
                          title="Delete sticker"
                          aria-label="Delete custom sticker"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[var(--nook-text-muted)]">Built-in Stickers</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {BUILTIN_STICKERS.map((stk) => (
                    <button
                      key={stk.id}
                      type="button"
                      onClick={() => {
                        onSendSticker(stk);
                        onClose();
                      }}
                      className="rounded-2xl p-3 bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] flex items-center justify-center hover:opacity-90 cursor-pointer"
                    >
                      <StickerGraphic sticker={stk} size="sm" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'create' && (
            <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
              <p className="text-xs text-[var(--nook-text-muted)]">
                Create a custom Badge or Photo sticker. Custom stickers stay saved for 24 hours.
              </p>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setKind('badge')}
                  className={`h-9 rounded-xl text-xs font-semibold border cursor-pointer ${
                    kind === 'badge'
                      ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] border-transparent'
                      : 'bg-[var(--nook-surface-muted)] border-[var(--nook-border)]'
                  }`}
                >
                  Badge Sticker
                </button>
                <button
                  type="button"
                  onClick={() => setKind('photo')}
                  className={`h-9 rounded-xl text-xs font-semibold border cursor-pointer ${
                    kind === 'photo'
                      ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] border-transparent'
                      : 'bg-[var(--nook-surface-muted)] border-[var(--nook-border)]'
                  }`}
                >
                  Photo Sticker
                </button>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold">Shape</span>
                <div className="grid grid-cols-3 gap-2">
                  {(['pill', 'round', 'badge'] as StickerShape[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setShape(s)}
                      className={`h-9 rounded-xl text-xs font-semibold capitalize border cursor-pointer ${
                        shape === s
                          ? 'bg-[var(--nook-primary-soft)] border-[var(--nook-primary)] text-[var(--nook-primary)]'
                          : 'bg-[var(--nook-surface-muted)] border-transparent'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold" htmlFor="sticker-label">
                  Label {kind === 'photo' ? '(optional)' : '(required)'}
                </label>
                <input
                  id="sticker-label"
                  type="text"
                  maxLength={24}
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="e.g. Good Morning!"
                  className="w-full h-10 px-3 rounded-xl bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)]"
                />
              </div>

              {kind === 'photo' ? (
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="w-full h-11 rounded-xl border border-dashed border-[var(--nook-border)] bg-[var(--nook-surface-muted)] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ImagePlus className="w-4 h-4 text-[var(--nook-primary)]" />
                    {imageDataUrl ? 'Change sticker photo' : 'Upload sticker photo'}
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handlePhotoUpload(e)}
                  />
                </div>
              ) : null}

              <div className="space-y-1.5">
                <span className="text-xs font-semibold">Color</span>
                <div className="flex items-center gap-2">
                  {BADGE_THEMES.map((t) => (
                    <button
                      key={t.index}
                      type="button"
                      onClick={() => setColorHex(t.swatch)}
                      className={`w-8 h-8 rounded-full border-2 cursor-pointer ${
                        colorHex === t.swatch ? 'border-[var(--nook-text)] scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: t.swatch }}
                      aria-label={t.name}
                    />
                  ))}
                </div>
              </div>

              <div className="rounded-2xl p-4 bg-[var(--nook-surface-muted)] flex flex-col items-center justify-center gap-2">
                <span className="text-[11px] text-[var(--nook-text-muted)]">Preview</span>
                <StickerGraphic
                  sticker={{
                    kind,
                    shape,
                    label: label.trim() || (kind === 'badge' ? 'Preview' : ''),
                    colorHex,
                    imageDataUrl,
                  }}
                />
              </div>

              {error ? <p className="text-xs text-red-600 dark:text-red-400">{error}</p> : null}

              <button
                type="submit"
                disabled={creating}
                className="w-full h-11 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-sm font-semibold hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                {creating ? 'Saving…' : 'Save 24h Custom Sticker'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
