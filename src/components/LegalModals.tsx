import React, { useState } from 'react';
import { CheckCircle2, FileText, Lock, ShieldCheck, X } from 'lucide-react';
import { POLICY_VERSION } from '../constants/themes';

interface LegalCenterModalProps {
  isOpen: boolean;
  initialTab?: 'terms' | 'privacy' | 'safety';
  onClose: () => void;
}

export const LegalCenterModal: React.FC<LegalCenterModalProps> = ({
  isOpen,
  initialTab = 'terms',
  onClose,
}) => {
  const [tab, setTab] = useState<'terms' | 'privacy' | 'safety'>(initialTab);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
      <div className="w-full max-w-xl max-h-[88dvh] flex flex-col rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--nook-border)]">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[var(--nook-primary)]" />
            <h2 className="font-display font-bold text-lg">Legal & Safety Center</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--nook-surface-muted)] cursor-pointer"
            aria-label="Close legal center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 pt-3 pb-2 border-b border-[var(--nook-border)] flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('terms')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              tab === 'terms'
                ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)]'
                : 'bg-[var(--nook-surface-muted)] text-[var(--nook-text-muted)] hover:text-[var(--nook-text)]'
            }`}
          >
            Terms & UGC
          </button>
          <button
            type="button"
            onClick={() => setTab('privacy')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              tab === 'privacy'
                ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)]'
                : 'bg-[var(--nook-surface-muted)] text-[var(--nook-text-muted)] hover:text-[var(--nook-text)]'
            }`}
          >
            Privacy & Data
          </button>
          <button
            type="button"
            onClick={() => setTab('safety')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              tab === 'safety'
                ? 'bg-[var(--nook-primary)] text-[var(--nook-primary-fg)]'
                : 'bg-[var(--nook-surface-muted)] text-[var(--nook-text-muted)] hover:text-[var(--nook-text)]'
            }`}
          >
            Safety & Rights
          </button>
        </div>

        <div className="p-6 overflow-y-auto nook-scroll space-y-4 text-sm leading-relaxed text-[var(--nook-text)]">
          {tab === 'terms' && (
            <>
              <div className="space-y-1">
                <h3 className="font-display font-bold text-base">1. Minimum Age & Eligibility</h3>
                <p className="text-[var(--nook-text-muted)]">
                  You must be at least 13 years old (or the higher digital consent age required in your country or region) to join or participate in Nook rooms.
                </p>
              </div>
              <div className="space-y-1">
                <h3 className="font-display font-bold text-base">2. Zero-Tolerance Community Rules</h3>
                <p className="text-[var(--nook-text-muted)]">
                  Nook enforces strict zero tolerance against harassment, bullying, hate speech, threats of violence, child sexual abuse material (CSAM) or exploitation, scams, impersonation, and automated spam. Room Hosts and Global Admins may delete messages or mute accounts immediately.
                </p>
              </div>
              <div className="space-y-1">
                <h3 className="font-display font-bold text-base">3. User-Generated Content (UGC)</h3>
                <p className="text-[var(--nook-text-muted)]">
                  You remain responsible for text, photos, stickers, and live audio/video shared in Nook. Do not upload copyrighted material without permission or share private personal data of others.
                </p>
              </div>
            </>
          )}

          {tab === 'privacy' && (
            <>
              <div className="space-y-1">
                <h3 className="font-display font-bold text-base">1. 24-Hour Auto-Delete</h3>
                <p className="text-[var(--nook-text-muted)]">
                  All room messages, direct 1-to-1 messages, custom stickers, and community-created rooms are designed to expire automatically after 24 hours.
                </p>
              </div>
              <div className="space-y-1">
                <h3 className="font-display font-bold text-base">2. Email & Identity Privacy</h3>
                <p className="text-[var(--nook-text-muted)]">
                  Your Google email address is never displayed in chat rooms, participant lists, or public profiles. Other participants only see your Guest Name, chosen Badge Color, optional avatar photo, and whether your account is Registered.
                </p>
              </div>
              <div className="space-y-1">
                <h3 className="font-display font-bold text-base">3. Just-in-Time Media Permissions</h3>
                <p className="text-[var(--nook-text-muted)]">
                  Camera and microphone access are requested only at the moment you click Camera, Video Stage, or a 1-to-1 Voice/Video Call. Live WebRTC streams are peer-to-peer and are never recorded on Nook servers.
                </p>
              </div>
            </>
          )}

          {tab === 'safety' && (
            <>
              <div className="space-y-1">
                <h3 className="font-display font-bold text-base">1. Reporting & Moderation</h3>
                <p className="text-[var(--nook-text-muted)]">
                  Every message includes a "Report message" action. Reports go directly to the Room Host and Global Admin moderation queue for review, deletion, or temporary mutes.
                </p>
              </div>
              <div className="space-y-1">
                <h3 className="font-display font-bold text-base">2. Instant Blocking & Mutual Consent DMs</h3>
                <p className="text-[var(--nook-text-muted)]">
                  You can block any participant at any time; their messages, typing indicators, video tiles, and direct chat requests are immediately hidden across all rooms. 1-to-1 private chats require recipient approval, and declined requests permanently prevent re-requesting.
                </p>
              </div>
              <div className="space-y-1">
                <h3 className="font-display font-bold text-base">3. Account & Data Deletion</h3>
                <p className="text-[var(--nook-text-muted)]">
                  In Profile &rarr; Safety, Legal & Data, you can permanently delete your profile, custom stickers, block list, registered directory entry, and authentication account at any time.
                </p>
              </div>
            </>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[var(--nook-border)] flex items-center justify-between text-xs text-[var(--nook-text-muted)]">
          <span>Policy version {POLICY_VERSION}</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

interface ComplianceAgreementModalProps {
  isOpen: boolean;
  mandatory?: boolean;
  onAccept: () => void;
  onClose?: () => void;
  onOpenLegal: () => void;
}

export const ComplianceAgreementModal: React.FC<ComplianceAgreementModalProps> = ({
  isOpen,
  mandatory = false,
  onAccept,
  onClose,
  onOpenLegal,
}) => {
  const [checked, setChecked] = useState(false);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-md max-h-[92dvh] flex flex-col rounded-3xl bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-xl overflow-hidden">
        {/* Compact Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--nook-border)] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-[var(--nook-primary)] shrink-0" />
            <h2 className="font-display font-bold text-sm sm:text-base truncate">
              Community &amp; Privacy Agreement
            </h2>
          </div>
          {!mandatory && onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--nook-surface-muted)] cursor-pointer shrink-0"
              aria-label="Close agreement"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--nook-text-muted)] shrink-0">
              <Lock className="w-3 h-3" />
              Required
            </span>
          )}
        </div>

        {/* Compact All-in-One Rules Summary */}
        <div className="px-4 py-3 space-y-1.5 overflow-y-auto nook-scroll">
          <div className="px-3 py-2 rounded-xl bg-[var(--nook-surface-muted)]">
            <p className="text-xs font-semibold text-[var(--nook-text)]">1. Minimum Age (13+)</p>
            <p className="text-[11px] text-[var(--nook-text-muted)] leading-snug mt-0.5">
              You confirm you are at least 13 years old (or local digital consent age).
            </p>
          </div>
          <div className="px-3 py-2 rounded-xl bg-[var(--nook-surface-muted)]">
            <p className="text-xs font-semibold text-[var(--nook-text)]">2. Zero-Tolerance Rules</p>
            <p className="text-[11px] text-[var(--nook-text-muted)] leading-snug mt-0.5">
              Harassment, hate speech, threats, CSAM, scams, and spam result in immediate removal or muting.
            </p>
          </div>
          <div className="px-3 py-2 rounded-xl bg-[var(--nook-surface-muted)]">
            <p className="text-xs font-semibold text-[var(--nook-text)]">3. Privacy &amp; 24-Hour Auto-Delete</p>
            <p className="text-[11px] text-[var(--nook-text-muted)] leading-snug mt-0.5">
              Email is never shown in chat. Messages &amp; custom rooms auto-delete after 24h; mic/cam ask just-in-time.
            </p>
          </div>
          <div className="px-3 py-2 rounded-xl bg-[var(--nook-surface-muted)]">
            <p className="text-xs font-semibold text-[var(--nook-text)]">4. Reporting, Blocking &amp; Deletion</p>
            <p className="text-[11px] text-[var(--nook-text-muted)] leading-snug mt-0.5">
              Report messages, block anyone instantly, or delete your account &amp; data anytime from Profile.
            </p>
          </div>
        </div>

        {/* Always-Visible Checkbox + Action Bar (Never Needs Scrolling) */}
        <div className="px-4 py-3 border-t border-[var(--nook-border)] bg-[var(--nook-surface)] space-y-2.5 shrink-0">
          <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[var(--nook-primary-soft)]/50 border border-[var(--nook-primary)]/25 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[var(--nook-primary)] rounded shrink-0 cursor-pointer"
            />
            <span className="text-[11px] sm:text-xs font-medium text-[var(--nook-text)] leading-snug">
              I&apos;m 13+ (or local consent age) and agree to Nook&apos;s Rules, Terms &amp; Privacy Policy (v{POLICY_VERSION}).
            </span>
          </label>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onOpenLegal}
              className="text-xs font-semibold text-[var(--nook-primary)] hover:underline cursor-pointer whitespace-nowrap"
            >
              Read full Terms
            </button>
            <button
              type="button"
              disabled={!checked}
              onClick={onAccept}
              className="inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-xl bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] text-xs sm:text-sm font-semibold disabled:opacity-45 hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Accept &amp; Continue
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
