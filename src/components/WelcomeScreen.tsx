import React, { useRef, useState } from 'react';
import { Camera, Eye, ImagePlus, Moon, Sun, Trash2 } from 'lucide-react';
import { BADGE_THEMES } from '../constants/themes';
import { sanitizeGuestName } from '../utils/names';
import { compressImageFile } from '../utils/media';
import { Avatar } from './Avatar';
import { CameraCaptureModal } from './CameraCaptureModal';
import { ProfilePhotoViewerModal } from './MessageModals';

interface WelcomeScreenProps {
  guestName: string;
  setGuestName: (name: string) => void;
  themeIndex: number;
  setThemeIndex: (idx: number) => void;
  photoDataUrl: string;
  setPhotoDataUrl: (url: string) => void;
  isDark: boolean;
  onToggleDark: () => void;
  consentChecked: boolean;
  setConsentChecked: (v: boolean) => void;
  onJoinGuest: () => Promise<void>;
  onJoinGoogle: () => Promise<void>;
  onOpenLegal: () => void;
  onRequireConsentModal: (pendingAction: 'guest' | 'google') => void;
  authLoading: 'guest' | 'google' | null;
  authError: string | null;
  onClearError: () => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  guestName,
  setGuestName,
  themeIndex,
  setThemeIndex,
  photoDataUrl,
  setPhotoDataUrl,
  isDark,
  onToggleDark,
  consentChecked,
  setConsentChecked,
  onJoinGuest,
  onJoinGoogle,
  onOpenLegal,
  onRequireConsentModal,
  authLoading,
  authError,
  onClearError,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [photoMenuOpen, setPhotoMenuOpen] = useState(false);
  const [photoViewerOpen, setPhotoViewerOpen] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  const trimmedName = sanitizeGuestName(guestName);
  const nameValid = trimmedName.length >= 2 && trimmedName.length <= 24;

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 320, 0.78, 180000);
      setPhotoDataUrl(compressed);
    } catch {
      // Fallback ignored if unsupported file
    }
  };

  const handleActionClick = (kind: 'guest' | 'google') => {
    onClearError();
    setNameError(null);
    if (kind === 'guest' && !nameValid) {
      setNameError('Please enter a Guest Name you will remember (2–24 characters).');
      nameInputRef.current?.focus();
      return;
    }
    if (!consentChecked) {
      onRequireConsentModal(kind);
      return;
    }
    if (kind === 'guest') {
      void onJoinGuest();
    } else {
      void onJoinGoogle();
    }
  };

  return (
    <div className="min-h-dvh w-full flex flex-col justify-between px-3 sm:px-6 py-2.5 sm:py-4 overflow-y-auto nook-scroll">
      {/* Top centered Brand Pill + Light/Dark toggle */}
      <header className="w-full max-w-xl mx-auto flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
        <div className="hidden sm:block sm:w-20 shrink-0" aria-hidden="true" />
        <div className="inline-flex items-center gap-1 sm:gap-2 px-2.5 sm:px-3.5 py-1.5 rounded-full bg-[var(--nook-surface)] border border-[var(--nook-border)] text-[11px] sm:text-xs font-medium shadow-2xs justify-center whitespace-nowrap">
          <span
            className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: BADGE_THEMES[themeIndex]?.swatch || '#C85A32' }}
          />
          <span className="font-display font-bold text-[var(--nook-text)] shrink-0">Nook</span>
          <span className="text-[var(--nook-text-muted)]">· Lightweight community rooms</span>
        </div>
        <button
          type="button"
          onClick={onToggleDark}
          className="h-8 sm:h-9 px-2 sm:px-3 rounded-full flex items-center justify-center gap-1 sm:gap-1.5 bg-[var(--nook-surface)] border border-[var(--nook-border)] text-[11px] sm:text-xs font-semibold text-[var(--nook-text)] hover:bg-[var(--nook-surface-muted)] transition-colors cursor-pointer shrink-0"
          aria-label={isDark ? 'Switch to normal (light) mode' : 'Switch to dark mode'}
          title={isDark ? 'Switch to normal mode' : 'Switch to dark mode'}
        >
          {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
          <span>{isDark ? 'Normal' : 'Dark'}</span>
        </button>
      </header>

      {/* Main Single-Viewport Center Stack */}
      <main className="w-full max-w-xl mx-auto flex flex-col gap-2 sm:gap-3 my-auto py-1.5">
        {/* Hero Illustration Card */}
        <div className="w-full rounded-3xl overflow-hidden border border-[var(--nook-border)] bg-[var(--nook-surface)] shadow-xs">
          <div className="relative w-full h-[104px] sm:h-[144px] md:h-[168px] bg-[#FAF5EE]">
            {!heroImgFailed ? (
              <img
                src="/src/assets/images/nook_hero_bubbles_1796411323091.jpg"
                alt="Overlapping warm editorial speech bubbles representing friendly Nook community rooms"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-[var(--nook-primary-soft)]">
                <span className="font-display font-bold text-lg text-[var(--nook-primary)]">Nook Community Spaces</span>
              </div>
            )}
          </div>
        </div>

        {/* Centered Headline & Subtitle */}
        <div className="text-center space-y-0.5 px-2">
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-balance">
            Drop into a room
          </h1>
          <p className="text-xs sm:text-sm text-[var(--nook-text-muted)] max-w-md mx-auto">
            Choose a memorable Guest Name or sign in with Google to join live rooms.
          </p>
        </div>

        {/* Compact Guest Identity & Join Card */}
        <section className="w-full rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] p-3.5 sm:p-4 shadow-xs space-y-3">
          {/* Row 1: Live circular avatar preview (clickable for Camera / Upload) + Guest Name preview */}
          <div className="relative flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setPhotoMenuOpen((prev) => !prev)}
                  className="relative group rounded-full cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)]"
                  title="Tap to take or upload a profile photo"
                  aria-label="Take or upload profile photo"
                  aria-expanded={photoMenuOpen}
                >
                  <Avatar
                    name={trimmedName || 'Guest'}
                    themeIndex={themeIndex}
                    photoDataUrl={photoDataUrl}
                    size="lg"
                  />
                  <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] border-2 border-[var(--nook-surface)] flex items-center justify-center shadow-xs group-hover:scale-110 transition-transform">
                    <Camera className="w-3 h-3" />
                  </span>
                </button>

                {photoMenuOpen ? (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setPhotoMenuOpen(false)}
                    />
                    <div className="absolute left-0 top-full mt-1.5 z-40 w-48 rounded-2xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xl p-1.5 space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoMenuOpen(false);
                          setCameraOpen(true);
                        }}
                        className="w-full px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2 hover:bg-[var(--nook-surface-muted)] cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5 text-[var(--nook-primary)]" />
                        Take Photo (Camera)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoMenuOpen(false);
                          fileInputRef.current?.click();
                        }}
                        className="w-full px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2 hover:bg-[var(--nook-surface-muted)] cursor-pointer"
                      >
                        <ImagePlus className="w-3.5 h-3.5 text-[var(--nook-primary)]" />
                        Upload Photo
                      </button>
                      {photoDataUrl ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setPhotoMenuOpen(false);
                              setPhotoViewerOpen(true);
                            }}
                            className="w-full px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2 hover:bg-[var(--nook-surface-muted)] cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-[var(--nook-primary)]" />
                            View Photo
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPhotoMenuOpen(false);
                              setPhotoDataUrl('');
                            }}
                            className="w-full px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2 hover:bg-red-500/10 text-red-600 dark:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove Photo
                          </button>
                        </>
                      ) : null}
                    </div>
                  </>
                ) : null}
              </div>

              <div className="min-w-0 flex-1">
                <p className="font-display font-bold text-sm sm:text-base truncate">
                  {trimmedName || 'Choose your Guest Name'}
                </p>
                <p className="text-[11px] text-[var(--nook-text-muted)] truncate">
                  {BADGE_THEMES[themeIndex]?.name} badge · Tap photo to {photoDataUrl ? 'change' : 'add'}
                </p>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handleFileSelect(e)}
            />
          </div>

          {/* Row 2: Custom Guest Name input (no preset random name) */}
          <div className="space-y-1">
            <div className="relative">
              <label htmlFor="guest-name-input" className="sr-only">
                Guest Name
              </label>
              <input
                ref={nameInputRef}
                id="guest-name-input"
                type="text"
                maxLength={24}
                value={guestName}
                onChange={(e) => {
                  setGuestName(e.target.value);
                  if (nameError) setNameError(null);
                }}
                placeholder="Enter a Guest Name you’ll remember (2–24 chars)"
                className={`w-full h-10 px-3 sm:px-3.5 rounded-xl bg-[var(--nook-surface-muted)] border text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)] ${
                  nameError ? 'border-red-500/70' : 'border-[var(--nook-border)]'
                }`}
              />
            </div>
            {nameError ? (
              <p className="text-xs text-red-600 dark:text-red-400 px-0.5">{nameError}</p>
            ) : null}
          </div>

          {/* Row 3: Badge color + Updates app theme + 6 circular swatches */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--nook-text)]">Badge color</span>
              <span className="text-[var(--nook-text-muted)]">Updates app theme</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              {BADGE_THEMES.map((theme) => {
                const active = themeIndex === theme.index;
                return (
                  <button
                    key={theme.index}
                    type="button"
                    onClick={() => setThemeIndex(theme.index)}
                    className={`flex-1 h-9 rounded-xl flex items-center justify-center border transition-transform cursor-pointer ${
                      active
                        ? 'border-[var(--nook-text)] scale-[1.03] bg-[var(--nook-surface-muted)]'
                        : 'border-transparent hover:bg-[var(--nook-surface-muted)]'
                    }`}
                    title={theme.name}
                    aria-label={`Select ${theme.name} theme`}
                    aria-pressed={active}
                  >
                    <span
                      className={`w-6 h-6 rounded-full border-2 transition-transform ${
                        active ? 'border-white dark:border-neutral-900 ring-2 ring-[var(--nook-text)]' : 'border-white/70'
                      }`}
                      style={{ backgroundColor: theme.swatch }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 4: Compact compliance consent row */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <label className="flex items-center gap-2 text-xs text-[var(--nook-text-muted)] cursor-pointer select-none min-w-0">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="w-4 h-4 rounded accent-[var(--nook-primary)] shrink-0 cursor-pointer"
              />
              <span className="leading-snug">
                I'm 13+ (or local consent age) &amp; agree to Terms, Rules &amp; Privacy.
              </span>
            </label>
            <button
              type="button"
              onClick={onOpenLegal}
              className="text-xs font-semibold text-[var(--nook-primary)] hover:underline whitespace-nowrap shrink-0 cursor-pointer px-1.5 py-1"
            >
              Terms
            </button>
          </div>

          {authError ? (
            <div className="rounded-xl px-3 py-2 bg-red-500/10 border border-red-500/20 text-xs text-red-700 dark:text-red-300 leading-relaxed">
              {authError}
            </div>
          ) : null}

          {/* Row 5: Side-by-side action buttons */}
          <div className="grid grid-cols-2 gap-2.5 pt-0.5">
            <button
              type="button"
              disabled={authLoading !== null}
              onClick={() => handleActionClick('guest')}
              className="h-11 px-4 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-sm font-semibold hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer whitespace-nowrap"
            >
              {authLoading === 'guest' ? 'Joining…' : 'Join as Guest'}
            </button>
            <button
              type="button"
              disabled={authLoading !== null}
              onClick={() => handleActionClick('google')}
              className="h-11 px-4 rounded-xl bg-transparent border border-[var(--nook-border)] text-[var(--nook-text)] text-sm font-semibold hover:bg-[var(--nook-surface-muted)] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-2"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>{authLoading === 'google' ? 'Signing in…' : 'Join with Google'}</span>
            </button>
          </div>
        </section>
      </main>

      {/* Footer privacy note */}
      <footer className="w-full max-w-xl mx-auto text-center text-[11px] sm:text-xs text-[var(--nook-text-muted)] py-1 shrink-0">
        Join as a guest or with Google · Email is never shown in chat.
      </footer>

      <CameraCaptureModal
        isOpen={cameraOpen}
        mode="photo"
        title="Profile Photo Snap"
        onClose={() => setCameraOpen(false)}
        onCapturePhoto={(url) => setPhotoDataUrl(url)}
      />

      <ProfilePhotoViewerModal
        isOpen={photoViewerOpen}
        guestName={trimmedName || 'Guest'}
        themeIndex={themeIndex}
        photoDataUrl={photoDataUrl}
        onClose={() => setPhotoViewerOpen(false)}
      />
    </div>
  );
};
