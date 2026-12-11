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
    <div className="h-dvh max-h-dvh w-full flex flex-col justify-center px-3 sm:px-6 py-2 sm:py-3 overflow-hidden [@media(max-height:500px)]:overflow-y-auto nook-scroll">
      {/* Main Single-Viewport Center Stack (Zero Scroll) */}
      <main className="w-full max-w-3xl mx-auto h-full md:h-auto flex flex-col justify-center gap-1.5 sm:gap-2.5">
        {/* Prominent Centered Brand Header + Top-Right Mode Toggle */}
        <header className="shrink-0 relative w-full flex flex-col items-center text-center">
          <button
            type="button"
            onClick={onToggleDark}
            className="absolute right-0 top-0 h-7 sm:h-8 px-2 sm:px-2.5 rounded-full flex items-center justify-center gap-1 bg-[var(--nook-surface)] border border-[var(--nook-border)] text-[11px] sm:text-xs font-semibold text-[var(--nook-text)] hover:bg-[var(--nook-surface-muted)] transition-colors cursor-pointer shrink-0"
            aria-label={isDark ? 'Switch to normal (light) mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to normal mode' : 'Switch to dark mode'}
          >
            {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{isDark ? 'Normal' : 'Dark'}</span>
          </button>

          <div className="inline-flex items-center justify-center gap-2 sm:gap-2.5">
            <span
              className="w-3 h-3 sm:w-4 sm:h-4 rounded-full shrink-0 shadow-xs"
              style={{ backgroundColor: BADGE_THEMES[themeIndex]?.swatch || '#C85A32' }}
              aria-hidden="true"
            />
            <h1 className="font-display font-black text-3xl sm:text-5xl tracking-tight leading-none text-[var(--nook-text)]">
              Nook
            </h1>
          </div>
          <p className="mt-0.5 sm:mt-1 text-xs sm:text-base font-semibold text-[var(--nook-text-muted)] tracking-tight">
            Lightweight community rooms
          </p>
        </header>

        {/* Flex-Sizing Hero Illustration Card (adapts cleanly to keep zero scroll) */}
        <div className="w-full flex-1 min-h-[72px] max-h-[144px] sm:max-h-[172px] md:flex-none md:h-[184px] rounded-2xl sm:rounded-3xl overflow-hidden border border-[var(--nook-border)] bg-[#FAF6EE] shadow-xs flex items-end justify-center">
          {!heroImgFailed ? (
            <img
              src="/src/assets/images/nook_community_friends_1797031259881.jpg"
              alt="Five friends standing together under floating warm speech bubbles representing Nook chat rooms and communities"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-contain object-bottom [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-[var(--nook-primary-soft)]">
              <span className="font-display font-bold text-base text-[var(--nook-primary)]">Nook Community Spaces</span>
            </div>
          )}
        </div>

        {authError ? (
          <div className="shrink-0 rounded-xl px-2.5 py-1.5 bg-red-500/10 border border-red-500/25 text-[11px] sm:text-xs text-red-700 dark:text-red-300 leading-snug">
            {authError}
          </div>
        ) : null}

        {/* Two Separate Compact Boxes with Clear OR Divider */}
        <div className="shrink-0 grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-1.5 sm:gap-3 items-stretch">
          {/* Box 1: Join as a Guest */}
          <section className="w-full rounded-2xl sm:rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] p-2.5 sm:p-4 shadow-xs flex flex-col justify-between gap-1.5 sm:gap-2.5">
            <div className="space-y-1.5 sm:space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-sm sm:text-base text-[var(--nook-text)] leading-tight">
                  Join as a Guest
                </h2>
                <span className="text-[10.5px] sm:text-[11px] text-[var(--nook-text-muted)]">
                  {BADGE_THEMES[themeIndex]?.name} badge
                </span>
              </div>

              {/* Avatar + Guest Name input combined on one clean row */}
              <div className="space-y-0.5">
                <div className="relative flex items-center gap-2 sm:gap-2.5">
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
                        size="md"
                        className="w-9 h-9 sm:w-10 sm:h-10"
                      />
                      <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] border-2 border-[var(--nook-surface)] flex items-center justify-center shadow-xs group-hover:scale-110 transition-transform">
                        <Camera className="w-2.5 h-2.5" />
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

                  <div className="flex-1 min-w-0">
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
                      placeholder="Enter Guest Name (2–24 chars)"
                      className={`w-full h-9 sm:h-10 px-3 rounded-xl bg-[var(--nook-surface-muted)] border text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[var(--nook-primary)] ${
                        nameError ? 'border-red-500/70' : 'border-[var(--nook-border)]'
                      }`}
                    />
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleFileSelect(e)}
                  />
                </div>
                {nameError ? (
                  <p className="text-[10.5px] text-red-600 dark:text-red-400 px-0.5 leading-tight">{nameError}</p>
                ) : null}
              </div>

              {/* Compact Badge Color Swatches */}
              <div className="flex items-center gap-1 sm:gap-1.5">
                {BADGE_THEMES.map((theme) => {
                  const active = themeIndex === theme.index;
                  return (
                    <button
                      key={theme.index}
                      type="button"
                      onClick={() => setThemeIndex(theme.index)}
                      className={`flex-1 h-6 sm:h-7 rounded-lg flex items-center justify-center border transition-transform cursor-pointer ${
                        active
                          ? 'border-[var(--nook-text)] bg-[var(--nook-surface-muted)]'
                          : 'border-transparent hover:bg-[var(--nook-surface-muted)]'
                      }`}
                      title={`${theme.name} theme`}
                      aria-label={`Select ${theme.name} theme`}
                      aria-pressed={active}
                    >
                      <span
                        className={`w-3.5 h-3.5 sm:w-5 sm:h-5 rounded-full border-2 ${
                          active ? 'border-white dark:border-neutral-900 ring-2 ring-[var(--nook-text)]' : 'border-white/70'
                        }`}
                        style={{ backgroundColor: theme.swatch }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              {/* Written 24-hour Guest auto-reset & immediate logout deletion notice */}
              <p className="text-[10.5px] sm:text-[11px] leading-tight sm:leading-snug text-[var(--nook-text-muted)]">
                Joining as a Guest resets your Guest Name and auto-deletes all session data immediately on logout or after 24 hours.
              </p>

              {/* 13+ Consent Checkbox inside Guest Box (above button, not below cards) */}
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 sm:gap-2 text-[10.5px] sm:text-[11px] text-[var(--nook-text-muted)] cursor-pointer select-none min-w-0">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    className="w-3.5 h-3.5 rounded accent-[var(--nook-primary)] shrink-0 cursor-pointer"
                  />
                  <span className="leading-tight truncate">
                    I&apos;m 13+ &amp; agree to Terms, Rules &amp; Privacy.
                  </span>
                </label>
                <button
                  type="button"
                  onClick={onOpenLegal}
                  className="text-[10.5px] sm:text-[11px] font-semibold text-[var(--nook-primary)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Terms
                </button>
              </div>

              <button
                type="button"
                disabled={authLoading !== null}
                onClick={() => handleActionClick('guest')}
                className="w-full h-9 sm:h-10 px-4 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs sm:text-sm font-semibold hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer whitespace-nowrap"
              >
                {authLoading === 'guest' ? 'Joining…' : 'Join as a Guest'}
              </button>
            </div>
          </section>

          {/* Clear OR Divider (Horizontal on Mobile, Vertical on Desktop) */}
          <div className="flex md:flex-col items-center justify-center gap-2 px-2 md:px-0.5" aria-hidden="true">
            <span className="flex-1 h-px md:h-auto md:w-px bg-[var(--nook-border)]" />
            <span className="px-2 py-0.5 rounded-md bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] text-[10px] sm:text-[11px] font-display font-extrabold tracking-widest text-[var(--nook-text-muted)] uppercase shrink-0">
              OR
            </span>
            <span className="flex-1 h-px md:h-auto md:w-px bg-[var(--nook-border)]" />
          </div>

          {/* Box 2: Register with Google */}
          <section className="w-full rounded-2xl sm:rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] p-2.5 sm:p-4 shadow-xs flex flex-col justify-between gap-1.5 sm:gap-2.5">
            <div className="space-y-1 sm:space-y-1.5">
              <h2 className="font-display font-bold text-sm sm:text-base text-[var(--nook-text)] leading-tight">
                Register with Google
              </h2>
              <p className="text-[11px] sm:text-xs text-[var(--nook-text-muted)] leading-tight sm:leading-snug">
                Sign in instantly with Google. Customize your name, photo, unique Nook ID &amp; status anytime in Profile.{' '}
                <span className="text-[var(--nook-text)] font-medium">Email is never shown in chat.</span>
              </p>
            </div>

            <button
              type="button"
              disabled={authLoading !== null}
              onClick={() => handleActionClick('google')}
              className="w-full h-9 sm:h-10 px-4 rounded-xl bg-white text-[#1f1f1f] border border-neutral-300 dark:border-white/25 hover:bg-neutral-100 active:scale-[0.99] disabled:opacity-60 transition-all shadow-xs cursor-pointer whitespace-nowrap flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold"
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
          </section>
        </div>
      </main>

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
