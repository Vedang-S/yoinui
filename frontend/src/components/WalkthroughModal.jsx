import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { uiSounds } from '../lib/uiSounds.js';
import { RoughStroke } from './RoughStroke.jsx';
import './WalkthroughModal.css';

function CloseIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

function CornerCrossStitch({ className }) {
  return (
    <svg
      className={className}
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M4 16 16 4" />
      <path d="M5 5 15 15" />
    </svg>
  );
}

function SlideStarIcon() {
  return (
    <svg
      className="walkthrough-modal__art"
      width="64"
      height="64"
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        className="wt-star-outline"
        pathLength="100"
        d="M32 10 38.4 24.4 54 25.8 42.2 36.2 45.8 51.6 32 43.4 18.2 51.6 21.8 36.2 10 25.8 25.6 24.4Z"
      />
      <circle
        className="wt-star-core"
        cx="32"
        cy="32"
        r="2.8"
        fill="currentColor"
        stroke="none"
      />
      <path className="wt-twinkle wt-twinkle--1" d="M13 13l3 3M16 13l-3 3" strokeWidth="1.4" />
      <path className="wt-twinkle wt-twinkle--2" d="M50 12l2.6 2.6M52.6 12 50 14.6" strokeWidth="1.3" />
      <path className="wt-twinkle wt-twinkle--3" d="M51 47l2.2 2.2M53.2 47 51 49.2" strokeWidth="1.3" />
    </svg>
  );
}

function SlideSkyIcon() {
  return (
    <svg
      className="walkthrough-modal__art"
      width="64"
      height="64"
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        className="wt-shooting-star"
        pathLength="100"
        d="M8 20 56 12"
        strokeWidth="1.4"
      />
      <path
        className="wt-constellation-line"
        pathLength="100"
        d="M19 46 32 22 45 43"
        strokeWidth="1.3"
        strokeDasharray="3 4"
      />
      <circle className="wt-node wt-node--1" cx="32" cy="22" r="2.8" fill="currentColor" stroke="none" />
      <circle className="wt-node wt-node--2" cx="19" cy="46" r="2.2" fill="currentColor" stroke="none" />
      <circle className="wt-node wt-node--3" cx="45" cy="43" r="2.5" fill="currentColor" stroke="none" />
      <path className="wt-chevron-left" d="M14 27 8 33l6 6" />
      <path className="wt-chevron-right" d="M50 27l6 6-6 6" />
    </svg>
  );
}

function SlideClothIcon() {
  return (
    <svg
      className="walkthrough-modal__art"
      width="64"
      height="64"
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect
        className="wt-cloth-patch"
        x="11"
        y="12"
        width="42"
        height="40"
        rx="7"
        strokeDasharray="5 4"
      />
      <circle className="wt-swatch wt-swatch--1" cx="24" cy="27" r="4.8" />
      <circle
        className="wt-swatch wt-swatch--2"
        cx="40"
        cy="27"
        r="4.8"
        fill="currentColor"
        stroke="none"
      />
      <path
        className="wt-wave"
        pathLength="100"
        d="M20 41c4-3.5 8 3.5 12 0s8 3.5 12 0"
        strokeWidth="1.75"
      />
    </svg>
  );
}

function SlidePrivateIcon() {
  return (
    <svg
      className="walkthrough-modal__art"
      width="64"
      height="64"
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle
        className="wt-halo"
        cx="32"
        cy="34"
        r="24"
        strokeDasharray="3 5"
        strokeWidth="1.2"
      />
      <rect x="17" y="29" width="30" height="22" rx="5" />
      <path d="M23 29v-6.5a9 9 0 0 1 18 0V29" />
      <path
        className="wt-lock-star"
        d="M32 35l1.6 3.4 3.7.4-2.8 2.5.8 3.7-3.3-1.9-3.3 1.9.8-3.7-2.8-2.5 3.7-.4Z"
        fill="currentColor"
        stroke="none"
      />
      <circle className="wt-mote wt-mote--1" cx="13" cy="22" r="1.5" fill="currentColor" stroke="none" />
      <circle className="wt-mote wt-mote--2" cx="51" cy="20" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

function LegendKeepsakeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
    </svg>
  );
}

function LegendFriendsIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function LegendSettingsIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

const SLIDES = [
  {
    id: 'daily-star',
    title: 'One good thing a day',
    body: "Tap today's star to save a line, a voice note, or a scrapbook with photos, 5s clips, ink, and stickers. Today stays open until 4 am.",
    Icon: SlideStarIcon,
    seed: 21,
  },
  {
    id: 'month-sky',
    title: 'Drift through your sky',
    body: 'Swipe left or right to visit past months, and tap any saved star to unroll it. Missed days are simply open sky.',
    Icon: SlideSkyIcon,
    seed: 37,
  },
  {
    id: 'custom-cloth',
    title: 'Your corner tools',
    body: 'Use the three top-right icons to open your keepsake dashboard, connect with friends, or customize cloths and sound.',
    Icon: SlideClothIcon,
    seed: 53,
    legend: [
      { id: 'keepsake', label: 'Keepsake', detail: 'Quilt, search & jar', Icon: LegendKeepsakeIcon },
      { id: 'friends', label: 'Friends', detail: 'Circle & codes', Icon: LegendFriendsIcon },
      { id: 'settings', label: 'Settings', detail: 'Cloths & sound', Icon: LegendSettingsIcon },
    ],
  },
  {
    id: 'private-local',
    title: 'Private on your device',
    body: 'Everything stays on your device, even offline. Make encrypted backups anytime, or choose stars to share with friends.',
    Icon: SlidePrivateIcon,
    seed: 71,
  },
];

export function WalkthroughModal({ onClose }) {
  const titleId = useId();
  const [step, setStep] = useState(0);
  const [navDirection, setNavDirection] = useState('next');
  const [isClosing, setIsClosing] = useState(false);

  const closeBtnRef = useRef(null);
  const previousFocusRef = useRef(null);
  const closeTimerRef = useRef(null);
  const closingRef = useRef(false);
  const touchStartRef = useRef(null);

  const triggerClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    uiSounds.playTap();

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    if (reducedMotion) {
      onClose();
      return;
    }

    setIsClosing(true);
    closeTimerRef.current = setTimeout(() => {
      onClose();
    }, 200);
  }, [onClose]);

  useEffect(() => {
    previousFocusRef.current = document.activeElement;
    closeBtnRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        triggerClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      clearTimeout(closeTimerRef.current);
      if (previousFocusRef.current instanceof HTMLElement) {
        previousFocusRef.current.focus();
      }
    };
  }, [triggerClose]);

  const current = SLIDES[step];
  const SlideIcon = current.Icon;
  const isFirst = step === 0;
  const isLast = step === SLIDES.length - 1;

  const goToStep = (nextStep) => {
    const clamped = Math.max(0, Math.min(SLIDES.length - 1, nextStep));
    if (clamped === step) return;
    uiSounds.playTap();
    setNavDirection(clamped > step ? 'next' : 'prev');
    setStep(clamped);
  };

  const handleNext = () => {
    if (isLast) {
      triggerClose();
      return;
    }
    goToStep(step + 1);
  };

  const handleBack = () => {
    goToStep(step - 1);
  };

  const handleTouchStart = (event) => {
    const touch = event.changedTouches?.[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = event.changedTouches?.[0];
    if (!start || !touch) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 44 || Math.abs(dx) <= Math.abs(dy) * 1.4) return;

    if (dx < 0 && !isLast) {
      goToStep(step + 1);
    } else if (dx > 0 && !isFirst) {
      goToStep(step - 1);
    }
  };

  return (
    <div
      className={
        isClosing
          ? 'walkthrough-modal__backdrop walkthrough-modal__backdrop--closing'
          : 'walkthrough-modal__backdrop'
      }
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          triggerClose();
        }
      }}
    >
      <div
        className={
          isClosing
            ? 'walkthrough-modal__card walkthrough-modal__card--closing'
            : 'walkthrough-modal__card'
        }
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <CornerCrossStitch className="walkthrough-modal__tack walkthrough-modal__tack--tl" />
        <CornerCrossStitch className="walkthrough-modal__tack walkthrough-modal__tack--br" />

        <div className="walkthrough-modal__specks" aria-hidden="true">
          <span className="walkthrough-modal__speck walkthrough-modal__speck--1" />
          <span className="walkthrough-modal__speck walkthrough-modal__speck--2" />
          <span className="walkthrough-modal__speck walkthrough-modal__speck--3" />
          <span className="walkthrough-modal__speck walkthrough-modal__speck--4" />
        </div>

        <div className="walkthrough-modal__topbar">
          <div className="walkthrough-modal__dots" role="group" aria-label="Guide steps">
            {SLIDES.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                className={
                  idx === step
                    ? 'walkthrough-modal__dot-btn walkthrough-modal__dot-btn--active'
                    : 'walkthrough-modal__dot-btn'
                }
                aria-label={`Step ${idx + 1} of ${SLIDES.length}: ${slide.title}`}
                aria-current={idx === step ? 'step' : undefined}
                onClick={() => goToStep(idx)}
              >
                <span className="walkthrough-modal__dot" aria-hidden="true" />
              </button>
            ))}
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            className="walkthrough-modal__close"
            aria-label="Close quick guide"
            onClick={triggerClose}
          >
            <CloseIcon />
          </button>
        </div>

        <div
          className={`walkthrough-modal__content walkthrough-modal__content--${navDirection}`}
          key={current.id}
        >
          <div className="walkthrough-modal__medallion">
            <span className="walkthrough-modal__medallion-ring" aria-hidden="true" />
            <SlideIcon />
          </div>
          <h2 id={titleId} className="walkthrough-modal__title">
            {current.title}
          </h2>
          <RoughStroke
            variant="small-underline"
            seed={current.seed}
            width={126}
            height={9}
          />
          <p className="walkthrough-modal__body">{current.body}</p>
          {current.legend ? (
            <ul className="walkthrough-modal__legend" aria-label="Top-right navigation icons">
              {current.legend.map((item) => {
                const ItemIcon = item.Icon;
                return (
                  <li key={item.id} className="walkthrough-modal__legend-item">
                    <span className="walkthrough-modal__legend-icon">
                      <ItemIcon />
                    </span>
                    <span className="walkthrough-modal__legend-label">
                      {item.label}
                    </span>
                    <span className="walkthrough-modal__legend-detail">
                      {item.detail}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>

        <div className="walkthrough-modal__footer">
          {!isFirst ? (
            <button
              type="button"
              className="walkthrough-modal__back"
              onClick={handleBack}
            >
              Back
            </button>
          ) : (
            <span aria-hidden="true" />
          )}

          <button
            type="button"
            className="walkthrough-modal__next"
            onClick={handleNext}
          >
            {isLast ? 'Start stitching' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
