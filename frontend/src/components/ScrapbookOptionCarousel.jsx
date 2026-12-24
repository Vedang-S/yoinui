import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import rough from 'roughjs';
import { ensureVisibleInkColor } from '../lib/colorContrast.js';
import { uiSounds } from '../lib/uiSounds.js';
import './ScrapbookOptionCarousel.css';

function extract(generator, drawable, stroke, strokeWidth = 1.15) {
  return generator.toPaths(drawable).map((info) => ({
    d: info.d,
    stroke: info.stroke || stroke,
    strokeWidth: info.strokeWidth || strokeWidth,
    fill: info.fill && info.fill !== 'none' ? info.fill : 'none',
  }));
}

function MiniOptionPreview({ id, kind, colors }) {
  const art = useMemo(() => {
    const generator = rough.generator();
    const bg = colors?.cloth ?? '#031427';
    const primary = ensureVisibleInkColor(colors?.thread ?? '#e8e0cf', bg, 3.2);
    const soft = ensureVisibleInkColor(colors?.threadSoft ?? '#a9b0b8', bg, 2.8);
    const accent = ensureVisibleInkColor(colors?.threadGold ?? '#d9b26a', bg, 3.4);
    const opts = {
      seed: id.length * 17 + 7,
      roughness: 1.0,
      bowing: 0.65,
      stroke: primary,
      strokeWidth: 1.15,
      disableMultiStroke: true,
    };

    const paths = [];
    const dots = [];
    const add = (drawable, stroke = primary, width = 1.15) => {
      paths.push(...extract(generator, drawable, stroke, width));
    };

    if (kind === 'animation') {
      switch (id) {
        case 'shooting-stars':
          add(generator.curve([[-18, 6], [-2, -2], [16, -9]], { ...opts, stroke: accent, strokeWidth: 1.4 }), accent, 1.4);
          dots.push({ cx: 16, cy: -9, r: 2, fill: accent }, { cx: -10, cy: -8, r: 1.1, fill: soft }, { cx: 6, cy: 8, r: 1.2, fill: primary });
          break;
        case 'fireflies':
          dots.push(
            { cx: -11, cy: -3, r: 4.5, fill: accent, opacity: 0.25 },
            { cx: -11, cy: -3, r: 1.9, fill: accent },
            { cx: 4, cy: 6, r: 4, fill: accent, opacity: 0.24 },
            { cx: 4, cy: 6, r: 1.6, fill: primary },
            { cx: 13, cy: -7, r: 3.8, fill: soft, opacity: 0.25 },
            { cx: 13, cy: -7, r: 1.5, fill: accent },
          );
          break;
        case 'drifting-petals':
          add(generator.polygon([[-10, -2], [-2, -8], [4, -3], [-3, 3]], { ...opts, stroke: accent, fill: accent, fillStyle: 'hachure', hachureGap: 3 }), accent);
          add(generator.polygon([[6, 2], [14, -2], [16, 4], [8, 8]], { ...opts, seed: 19, stroke: soft }), soft);
          dots.push({ cx: -14, cy: 7, r: 1.3, fill: accent }, { cx: 2, cy: -9, r: 1.1, fill: soft });
          break;
        case 'soft-snow':
          add(generator.line(-10, -6, -6, -2, { ...opts, stroke: soft, strokeWidth: 1 }), soft, 1);
          add(generator.line(-10, -2, -6, -6, { ...opts, seed: 9, stroke: soft, strokeWidth: 1 }), soft, 1);
          dots.push(
            { cx: 6, cy: -7, r: 1.8, fill: primary },
            { cx: 12, cy: 4, r: 1.5, fill: soft },
            { cx: -2, cy: 7, r: 1.6, fill: primary },
            { cx: -14, cy: 6, r: 1.2, fill: soft },
          );
          break;
        case 'rain-threads':
          for (const [rx, ry] of [[-12, -10], [-2, -6], [8, -11], [14, -4]]) {
            add(generator.line(rx, ry, rx - 3, ry + 11, { ...opts, seed: rx + 30, stroke: soft, strokeWidth: 1 }), soft, 1);
          }
          add(generator.ellipse(0, 9, 20, 6, { ...opts, seed: 41, stroke: accent, strokeWidth: 1 }), accent, 1);
          break;
        case 'hearth-embers':
          add(generator.curve([[-4, 10], [-7, 0], [-2, -10]], { ...opts, stroke: soft, strokeWidth: 1 }), soft, 1);
          add(generator.curve([[6, 9], [10, 0], [5, -9]], { ...opts, seed: 13, stroke: soft, strokeWidth: 1 }), soft, 1);
          dots.push({ cx: -10, cy: 2, r: 1.9, fill: accent }, { cx: 2, cy: -3, r: 1.6, fill: accent }, { cx: 13, cy: -7, r: 1.4, fill: primary });
          break;
        case 'floating-lanterns':
          add(generator.polygon([[-8, -9], [2, -9], [4, 2], [-10, 2]], { ...opts, stroke: accent, fill: accent, fillStyle: 'hachure', hachureGap: 3.5 }), accent);
          add(generator.line(-3, 2, -3, 7, { ...opts, seed: 12, stroke: soft }), soft);
          add(generator.polygon([[9, -2], [16, -2], [17, 6], [8, 6]], { ...opts, seed: 15, stroke: primary }), primary);
          dots.push({ cx: -3, cy: -3, r: 1.7, fill: accent });
          break;
        case 'dandelion-seeds':
          for (let i = 0; i < 5; i += 1) {
            const a = -Math.PI * 0.85 + (i / 4) * Math.PI * 0.7;
            add(generator.line(-4, -2, -4 + Math.cos(a) * 8, -2 + Math.sin(a) * 8, { ...opts, seed: 21 + i, stroke: soft, strokeWidth: 0.9 }), soft, 0.9);
          }
          add(generator.line(-4, -2, -2, 10, { ...opts, seed: 30, stroke: soft, strokeWidth: 0.9 }), soft, 0.9);
          dots.push({ cx: -2, cy: 10, r: 1.3, fill: accent }, { cx: 11, cy: -4, r: 1.2, fill: primary });
          break;
        case 'tide-ripples':
          add(generator.ellipse(0, 1, 24, 10, { ...opts, stroke: soft, strokeWidth: 1 }), soft, 1);
          add(generator.ellipse(0, 1, 13, 5, { ...opts, seed: 11, stroke: accent, strokeWidth: 1.1 }), accent, 1.1);
          break;
        case 'glimmer-motes':
          add(generator.line(-8, -8, -8, 0, { ...opts, stroke: accent, strokeWidth: 1 }), accent, 1);
          add(generator.line(-12, -4, -4, -4, { ...opts, seed: 9, stroke: accent, strokeWidth: 1 }), accent, 1);
          dots.push({ cx: 9, cy: -5, r: 1.9, fill: accent }, { cx: 4, cy: 7, r: 1.6, fill: primary }, { cx: -2, cy: 4, r: 1.1, fill: soft });
          break;
        case 'default':
          add(generator.circle(0, 0, 18, { ...opts, stroke: accent, strokeWidth: 1.1 }), accent, 1.1);
          dots.push({ cx: 0, cy: 0, r: 2.2, fill: accent });
          break;
        case 'none':
        default:
          add(generator.line(-14, 0, 14, 0, { ...opts, stroke: soft, strokeWidth: 1 }), soft, 1);
          break;
      }
    } else {
      switch (id) {
        case 'stitched-night-sky':
          add(generator.line(-14, 4, -2, -6, { ...opts, stroke: soft }), soft);
          add(generator.line(-2, -6, 12, -2, { ...opts, seed: 9, stroke: soft }), soft);
          dots.push({ cx: -14, cy: 4, r: 1.8, fill: accent }, { cx: -2, cy: -6, r: 1.8, fill: primary }, { cx: 12, cy: -2, r: 1.6, fill: primary });
          break;
        case 'pressed-botanicals':
          add(generator.curve([[-12, 10], [-2, 0], [10, -10]], { ...opts, stroke: soft }), soft);
          add(generator.polygon([[-4, 2], [-10, -6], [-2, -8]], { ...opts, seed: 9, stroke: accent }), accent);
          add(generator.polygon([[2, -2], [11, -1], [8, 6]], { ...opts, seed: 13, stroke: primary }), primary);
          break;
        case 'cocoa-hearth':
          add(generator.polygon([[-10, -2], [6, -2], [4, 11], [-8, 11]], { ...opts, stroke: primary }), primary);
          add(generator.curve([[6, 0], [12, 2], [11, 8], [5, 8]], { ...opts, seed: 9, stroke: primary }), primary);
          add(generator.curve([[-4, -5], [-6, -11]], { ...opts, seed: 13, stroke: accent }), accent);
          add(generator.curve([[2, -5], [4, -11]], { ...opts, seed: 17, stroke: accent }), accent);
          break;
        case 'paper-lanterns':
          add(generator.polygon([[-8, -9], [8, -9], [10, 0], [7, 8], [-7, 8], [-10, 0]], { ...opts, stroke: accent, fill: accent, fillStyle: 'hachure', hachureGap: 3.5 }), accent);
          add(generator.line(0, 8, 0, 14, { ...opts, seed: 9, stroke: accent }), accent);
          dots.push({ cx: 0, cy: 0, r: 2.1, fill: accent });
          break;
        case 'rainy-moss':
          add(generator.polygon([[-10, 1], [0, -10], [10, 1]], { ...opts, stroke: accent, fill: accent, fillStyle: 'hachure', hachureGap: 3.2 }), accent);
          add(generator.polygon([[-3, 1], [3, 1], [4, 11], [-4, 11]], { ...opts, seed: 9, stroke: primary }), primary);
          dots.push({ cx: 12, cy: -5, r: 1.6, fill: soft });
          break;
        case 'seaside-tide':
          add(generator.polygon([[0, 10], [-12, -2], [-6, -9], [6, -9], [12, -2]], { ...opts, stroke: primary }), primary);
          add(generator.line(0, 10, 0, -9, { ...opts, seed: 9, stroke: soft, strokeWidth: 0.9 }), soft, 0.9);
          add(generator.line(0, 10, -6, -8, { ...opts, seed: 11, stroke: soft, strokeWidth: 0.9 }), soft, 0.9);
          add(generator.line(0, 10, 6, -8, { ...opts, seed: 13, stroke: soft, strokeWidth: 0.9 }), soft, 0.9);
          break;
        case 'tea-garden':
          add(generator.curve([[-14, 7], [0, 0], [14, -6]], { ...opts, stroke: primary }), primary);
          for (let i = 0; i < 5; i += 1) {
            const a = (i / 5) * Math.PI * 2;
            add(generator.ellipse(Math.cos(a) * 4.2, Math.sin(a) * 4.2, 4.2, 3.4, { ...opts, seed: 10 + i, stroke: accent, strokeWidth: 0.85 }), accent, 0.85);
          }
          dots.push({ cx: 0, cy: 0, r: 1.6, fill: accent });
          break;
        case 'storybook-clouds':
          add(generator.polygon([[-15, 5], [-16, -2], [-8, -6], [-2, -10], [6, -6], [14, -2], [13, 5]], { ...opts, stroke: primary }), primary);
          add(generator.polygon([[6, -11], [12, -6], [6, -1], [0, -6]], { ...opts, seed: 15, stroke: accent }), accent);
          break;
        case 'meadow-moths':
          add(generator.polygon([[0, -1], [-14, -9], [-12, 5], [-3, 9]], { ...opts, stroke: accent }), accent);
          add(generator.polygon([[0, -1], [14, -9], [12, 5], [3, 9]], { ...opts, seed: 9, stroke: accent }), accent);
          add(generator.line(0, -7, 0, 9, { ...opts, seed: 13, stroke: primary }), primary);
          break;
        case 'autumn-stitch':
          add(generator.polygon([[0, 11], [-9, 4], [-10, -4], [-4, -10], [0, -13], [4, -10], [10, -4], [9, 4]], { ...opts, stroke: accent, fill: accent, fillStyle: 'hachure', hachureGap: 3.6 }), accent);
          add(generator.line(0, 13, 0, -9, { ...opts, seed: 11, stroke: primary }), primary);
          break;
        case 'none':
        default:
          add(generator.line(-14, 0, 14, 0, { ...opts, stroke: soft, strokeWidth: 1 }), soft, 1);
          break;
      }
    }

    return { paths, dots };
  }, [colors?.cloth, colors?.thread, colors?.threadGold, colors?.threadSoft, id, kind]);

  return (
    <svg
      width="48"
      height="32"
      viewBox="-22 -15 44 30"
      aria-hidden="true"
      focusable="false"
    >
      {art.paths.map((info, i) => (
        <path
          key={`p-${i}`}
          d={info.d}
          fill={info.fill}
          stroke={info.stroke}
          strokeWidth={info.strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {art.dots.map((dot, i) => (
        <circle
          key={`d-${i}`}
          cx={dot.cx}
          cy={dot.cy}
          r={dot.r}
          fill={dot.fill}
          opacity={dot.opacity}
        />
      ))}
    </svg>
  );
}

/**
 * Calm horizontal visual carousel for picking background decorations or living
 * animations without overwhelming the screen with a wall of buttons.
 */
export function ScrapbookOptionCarousel({
  options,
  value,
  onChange,
  kind = 'animation',
  colors,
  ariaLabel,
}) {
  const trackRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const activeOption = options.find((opt) => opt.id === value) ?? options[0];

  const syncScrollEdges = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return undefined;

    const raf = requestAnimationFrame(syncScrollEdges);
    let observer;
    if (typeof ResizeObserver === 'function') {
      observer = new ResizeObserver(syncScrollEdges);
      observer.observe(el);
    }
    window.addEventListener('resize', syncScrollEdges);

    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener('resize', syncScrollEdges);
    };
  }, [options.length, syncScrollEdges]);

  const scrollTrack = (direction) => {
    const el = trackRef.current;
    if (!el) return;
    uiSounds.playTap();
    el.scrollBy({ left: direction * 240, behavior: 'smooth' });
  };

  return (
    <div className="option-carousel">
      <div className="option-carousel__head">
        <span className="option-carousel__selected">
          Selected: <strong>{activeOption?.label ?? 'None'}</strong>
        </span>
      </div>

      <div className="option-carousel__rail">
        {canScrollLeft ? (
          <button
            type="button"
            className="option-carousel__edge-btn option-carousel__edge-btn--left"
            aria-label={`Scroll ${ariaLabel || 'options'} left`}
            onClick={() => scrollTrack(-1)}
          >
            <span className="option-carousel__edge-pill" aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10 3.5 5.5 8 10 12.5" />
              </svg>
            </span>
          </button>
        ) : null}

        <div
          ref={trackRef}
          className="option-carousel__track"
          role="group"
          aria-label={ariaLabel}
          onScroll={syncScrollEdges}
        >
          {options.map((opt) => {
            const active = opt.id === value;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                className={
                  active
                    ? 'option-carousel__card option-carousel__card--active'
                    : 'option-carousel__card'
                }
                onClick={() => {
                  uiSounds.playTap();
                  onChange?.(opt.id);
                }}
              >
                <span
                  className="option-carousel__preview"
                  style={{ backgroundColor: colors?.cloth ?? undefined }}
                >
                  <MiniOptionPreview id={opt.id} kind={kind} colors={colors} />
                </span>
                <span className="option-carousel__label">{opt.label}</span>
              </button>
            );
          })}
        </div>

        {canScrollRight ? (
          <button
            type="button"
            className="option-carousel__edge-btn option-carousel__edge-btn--right"
            aria-label={`Scroll ${ariaLabel || 'options'} right`}
            onClick={() => scrollTrack(1)}
          >
            <span className="option-carousel__edge-pill" aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 3.5 10.5 8 6 12.5" />
              </svg>
            </span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
