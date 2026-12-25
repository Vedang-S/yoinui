import { Component, useEffect, useState } from 'react';
import { uiSounds } from '../lib/uiSounds.js';
import { BackArrowButton } from './BackArrowButton.jsx';
import { RoughStroke } from './RoughStroke.jsx';

/**
 * Escapable Suspense fallback for lazy cloth sheets so users are never trapped
 * on "Unrolling cloth…" during slow, stalled, or offline chunk loads.
 */
export function SheetLoadingFallback({ label = 'Unrolling cloth…', onClose }) {
  const [showCancel, setShowCancel] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setShowCancel(true);
    }, 2000);

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && onClose) {
        event.stopPropagation();
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  return (
    <div
      className="sky-screen__sheet-fallback"
      role="status"
      aria-live="polite"
    >
      <p className="sky-screen__sheet-fallback-text">{label}</p>
      {showCancel && onClose ? (
        <button
          type="button"
          className="sky-screen__sheet-cancel"
          onClick={() => {
            uiSounds.playTap();
            onClose();
          }}
        >
          <span>Cancel</span>
          <RoughStroke variant="small-underline" seed={59} width={50} height={6} />
        </button>
      ) : null}
    </div>
  );
}

function SheetRecoveryView({ onClose, onRetry, inline = false }) {
  useEffect(() => {
    if (!onClose) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className={
        inline
          ? 'sky-screen__sheet-error sky-screen__sheet-error--inline'
          : 'sky-screen__sheet-error'
      }
      role="alert"
    >
      {onClose ? (
        <div className="sky-screen__sheet-error-top">
          <BackArrowButton
            onClick={onClose}
            label="Back to sky"
            seed={29}
          />
        </div>
      ) : null}
      <div className="sky-screen__sheet-error-card">
        <p className="sky-screen__sheet-error-title">
          This sheet couldn&apos;t finish unrolling.
        </p>
        <p className="sky-screen__sheet-error-note">
          If you&apos;re offline or an update just arrived, try again or refresh the app.
        </p>
        <div className="sky-screen__sheet-error-actions">
          {onRetry ? (
            <button
              type="button"
              className="sky-screen__sheet-error-btn sky-screen__sheet-error-btn--primary"
              onClick={() => {
                uiSounds.playTap();
                onRetry();
              }}
            >
              Try again
            </button>
          ) : null}
          <button
            type="button"
            className="sky-screen__sheet-error-btn"
            onClick={() => {
              uiSounds.playTap();
              window.location.reload();
            }}
          >
            Refresh app
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Error boundary wrapping lazy-loaded cloth sheets so chunk or runtime errors
 * recover calmly with Try again / Refresh app / Back options.
 */
export class SheetErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <SheetRecoveryView
          onClose={this.props.onClose}
          onRetry={this.props.onRetry}
          inline={this.props.inline}
        />
      );
    }
    return this.props.children;
  }
}
