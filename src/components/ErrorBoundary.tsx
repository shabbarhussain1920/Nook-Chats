import React from 'react';
import { AlertTriangle, ExternalLink, RotateCcw } from 'lucide-react';
import { FIRESTORE_UPGRADE_URL, isQuotaExceededError } from '../lib/firebase';

interface State {
  hasError: boolean;
  message: string;
  isQuota: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isQuota: false };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
      isQuota: isQuotaExceededError(error),
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh flex items-center justify-center p-6 bg-[var(--nook-bg)] text-[var(--nook-text)]">
          <div className="max-w-md w-full rounded-3xl p-6 bg-[var(--nook-surface)] border border-[var(--nook-border)] shadow-sm text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl flex items-center justify-center bg-red-500/10 text-red-600 dark:text-red-400">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-display font-bold">
              {this.state.isQuota ? 'Daily Database Quota Reached' : 'Something interrupted Nook'}
            </h2>
            <p className="text-sm text-[var(--nook-text-muted)] break-words">
              {this.state.isQuota
                ? 'This Firestore free-tier database hit its daily read limit. Quota resets automatically at midnight Pacific time, or you can upgrade the database in Firebase Console.'
                : this.state.message.startsWith('{')
                ? 'A database permission or connection check interrupted this action. Please reload to reconnect.'
                : this.state.message}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {this.state.isQuota ? (
                <a
                  href={FIRESTORE_UPGRADE_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium bg-[var(--nook-surface-muted)] border border-[var(--nook-border)] hover:opacity-90 transition-opacity"
                >
                  <ExternalLink className="w-4 h-4" />
                  Upgrade Database
                </a>
              ) : null}
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-[var(--nook-primary)] text-[var(--nook-primary-fg)] hover:opacity-95 transition-opacity cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Reload Nook
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
