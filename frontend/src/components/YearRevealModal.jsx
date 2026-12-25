import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { formatDateKeyParts } from '../lib/keepsakeDate.js';
import {
  pickPageVariations,
  YEAR_REVEAL_VARIATIONS,
} from '../lib/keepsakeDrawer.js';
import { uiSounds } from '../lib/uiSounds.js';
import { RoughStroke } from './RoughStroke.jsx';
import { StitchedStar } from './StitchedStar.jsx';
import './YearRevealModal.css';

function CloseIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

function CornerCrossStitch({ className }) {
  return (
    <svg
      className={className}
      width="16"
      height="16"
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

function GarlandArc() {
  return (
    <svg
      className="year-reveal__garland"
      viewBox="0 0 360 44"
      fill="none"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M-4 8 Q180 42 364 8"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeDasharray="4 4"
        opacity="0.48"
      />
      <g className="year-reveal__charm year-reveal__charm--1">
        <path d="M74 22 L75.6 25.4 L79.3 25.8 L76.6 28.2 L77.3 31.8 L74 30 L70.7 31.8 L71.4 28.2 L68.7 25.8 L72.4 25.4 Z" fill="currentColor" />
      </g>
      <g className="year-reveal__charm year-reveal__charm--2">
        <circle cx="136" cy="28" r="2.2" fill="currentColor" opacity="0.72" />
      </g>
      <g className="year-reveal__charm year-reveal__charm--3">
        <path d="M180 26 L182 30.2 L186.6 30.6 L183.2 33.6 L184.1 38 L180 35.8 L175.9 38 L176.8 33.6 L173.4 30.6 L178 30.2 Z" fill="currentColor" />
      </g>
      <g className="year-reveal__charm year-reveal__charm--4">
        <circle cx="226" cy="28" r="2.2" fill="currentColor" opacity="0.72" />
      </g>
      <g className="year-reveal__charm year-reveal__charm--5">
        <path d="M286 22 L287.6 25.4 L291.3 25.8 L288.6 28.2 L289.3 31.8 L286 30 L282.7 31.8 L283.4 28.2 L280.7 25.8 L284.4 25.4 Z" fill="currentColor" />
      </g>
    </svg>
  );
}

function ThreadGlides() {
  return (
    <svg
      className="year-reveal__glide"
      viewBox="0 0 400 480"
      fill="none"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        className="year-reveal__glide-path year-reveal__glide-path--1"
        pathLength="100"
        d="M-20 132 Q190 88 420 154"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <path
        className="year-reveal__glide-path year-reveal__glide-path--2"
        pathLength="100"
        d="M420 356 Q210 398 -20 330"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

const BURST_ANGLES = [
  { id: '1', tx: '0px', ty: '-66px', delay: '160ms', size: 'lg' },
  { id: '2', tx: '58px', ty: '-34px', delay: '210ms', size: 'sm' },
  { id: '3', tx: '56px', ty: '34px', delay: '250ms', size: 'md' },
  { id: '4', tx: '0px', ty: '64px', delay: '190ms', size: 'sm' },
  { id: '5', tx: '-58px', ty: '32px', delay: '230ms', size: 'md' },
  { id: '6', tx: '-56px', ty: '-36px', delay: '270ms', size: 'lg' },
];

export function YearRevealModal({
  year,
  mode = 'highlights',
  stars = [],
  onOpenMemory,
  onClose,
}) {
  const titleId = useId();
  const [index, setIndex] = useState(0);
  const [pageVariations] = useState(() =>
    pickPageVariations(Math.max(1, stars.length)),
  );
  const closeBtnRef = useRef(null);
  const touchStartRef = useRef(null);

  const handleClose = useCallback(() => {
    uiSounds.playTap();
    onClose();
  }, [onClose]);

  useEffect(() => {
    closeBtnRef.current?.focus();
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleClose();
      } else if (event.key === 'ArrowRight' && index < stars.length - 1) {
        setIndex((n) => n + 1);
      } else if (event.key === 'ArrowLeft' && index > 0) {
        setIndex((n) => n - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleClose, index, stars.length]);

  if (stars.length === 0) return null;

  const current = stars[Math.min(index, stars.length - 1)];
  const parts = formatDateKeyParts(current.dateKey);
  const isLast = index >= stars.length - 1;
  const activeVariation =
    pageVariations[index] ?? YEAR_REVEAL_VARIATIONS[index % YEAR_REVEAL_VARIATIONS.length];

  const goTo = (nextIdx) => {
    const clamped = Math.max(0, Math.min(stars.length - 1, nextIdx));
    if (clamped === index) return;
    uiSounds.playTap();
    setIndex(clamped);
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
    if (dx < 0) goTo(index + 1);
    else goTo(index - 1);
  };

  return (
    <div
      className="year-reveal__backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) handleClose();
      }}
    >
      <div
        className="year-reveal__booklet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <CornerCrossStitch className="year-reveal__tack year-reveal__tack--tl" />
        <CornerCrossStitch className="year-reveal__tack year-reveal__tack--br" />

        <ThreadGlides />

        <div className="year-reveal__motes" aria-hidden="true">
          <span className="year-reveal__mote year-reveal__mote--1" />
          <span className="year-reveal__mote year-reveal__mote--2" />
          <span className="year-reveal__mote year-reveal__mote--3" />
          <span className="year-reveal__mote year-reveal__mote--4" />
          <span className="year-reveal__mote year-reveal__mote--5" />
          <span className="year-reveal__mote year-reveal__mote--6" />
          <span className="year-reveal__mote year-reveal__mote--7" />
        </div>

        <GarlandArc />

        <div className="year-reveal__progress" role="group" aria-label="Reveal progress">
          {stars.map((star, idx) => (
            <button
              key={star.dateKey}
              type="button"
              className="year-reveal__seg"
              aria-label={`Jump to page ${idx + 1} of ${stars.length}`}
              aria-current={idx === index ? 'step' : undefined}
              onClick={() => goTo(idx)}
            >
              <span className="year-reveal__seg-track" aria-hidden="true">
                <span
                  className={
                    idx < index
                      ? 'year-reveal__seg-fill year-reveal__seg-fill--done'
                      : idx === index
                        ? 'year-reveal__seg-fill year-reveal__seg-fill--active'
                        : 'year-reveal__seg-fill'
                  }
                />
              </span>
            </button>
          ))}
        </div>

        <div className="year-reveal__topbar">
          <button
            ref={closeBtnRef}
            type="button"
            className="year-reveal__close"
            aria-label="Close year reveal"
            onClick={handleClose}
          >
            <CloseIcon />
          </button>
        </div>

        <div
          key={`${current.dateKey}-${index}`}
          className={`year-reveal__page year-reveal__page--v-${activeVariation}`}
        >
          <p className="year-reveal__eyebrow year-reveal__beat year-reveal__beat--1">
            {mode === 'favourites'
              ? `Kept close from ${year}`
              : `A light from ${year}`}
          </p>

          <div className="year-reveal__nest year-reveal__beat year-reveal__beat--2">
            {activeVariation === 'ripple-ring' ? (
              <span className="year-reveal__ripples" aria-hidden="true">
                <span className="year-reveal__ripple year-reveal__ripple--1" />
                <span className="year-reveal__ripple year-reveal__ripple--2" />
              </span>
            ) : activeVariation === 'shimmer-fade' ? (
              <svg
                className="year-reveal__ticks"
                viewBox="0 0 140 140"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M70 4v10M70 126v10M4 70h10M126 70h10M24 24l7 7M109 109l7 7M116 24l-7 7M31 109l-7 7" />
              </svg>
            ) : (
              <span className="year-reveal__burst" aria-hidden="true">
                {BURST_ANGLES.map((sp) => (
                  <span
                    key={sp.id}
                    className={`year-reveal__burst-spark year-reveal__burst-spark--${sp.size}`}
                    style={{
                      '--burst-x': sp.tx,
                      '--burst-y': sp.ty,
                      animationDelay: sp.delay,
                    }}
                  />
                ))}
              </span>
            )}
            <span className="year-reveal__nest-ring" aria-hidden="true" />
            <StitchedStar
              seed={current.seed ?? current.day}
              variant={current.favourite ? 'favourite' : 'saved'}
              threadId={current.threadId}
              size={68}
              animateStitch
              interactive={false}
            />
          </div>

          <div className="year-reveal__date-block year-reveal__beat year-reveal__beat--3">
            <h2 id={titleId} className="year-reveal__date">
              {parts.displayDate}
            </h2>
            <RoughStroke
              variant="small-underline"
              seed={current.seed ?? 31}
              width={118}
              height={8}
            />
          </div>

          <p className="year-reveal__text year-reveal__beat year-reveal__beat--4">
            {current.text?.trim()
              ? `\u201C${current.text.trim()}\u201D`
              : 'A quiet stitched keepsake.'}
          </p>

          <div className="year-reveal__after year-reveal__beat year-reveal__beat--5">
            {isLast ? (
              <p className="year-reveal__signoff">
                A quiet year of good things, kept safe on your cloth.
              </p>
            ) : null}

            <button
              type="button"
              className="year-reveal__open-link"
              onClick={() => {
                uiSounds.playTap();
                onOpenMemory(current.dateKey);
              }}
            >
              Open full star
            </button>
          </div>
        </div>

        <div className="year-reveal__footer">
          <button
            type="button"
            className="year-reveal__nav"
            disabled={index === 0}
            aria-label="Previous star"
            onClick={() => goTo(index - 1)}
          >
            ← Back
          </button>

          <span className="year-reveal__counter" aria-hidden="true">
            {index + 1} / {stars.length}
          </span>

          <button
            type="button"
            className="year-reveal__nav year-reveal__nav--primary"
            onClick={() => {
              if (isLast) handleClose();
              else goTo(index + 1);
            }}
          >
            {isLast ? 'Done' : 'Next →'}
          </button>
        </div>
      </div>
    </div>
  );
}
