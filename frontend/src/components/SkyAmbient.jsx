import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import rough from 'roughjs';
import { compareMonthKeys } from '../lib/keepsakeDate.js';
import {
  buildConstellationInstance,
  buildMoonLitPolygon,
  buildStarfield,
  CONSTELLATION_TEMPLATES,
  getConstellationZones,
  getMoonDateForMonth,
  getMoonPhase,
  seededUnit,
} from '../lib/skyCraft.js';
import { getStarSeed } from '../lib/starField.js';
import { useTheme } from '../themes/useTheme.js';
import './SkyAmbient.css';

const MAX_CONSTELLATION_SLOTS = 6;

function buildInitialSlots(monthSeed) {
  const count = CONSTELLATION_TEMPLATES.length;
  const start = Math.abs(monthSeed) % count;
  const slots = [];
  for (let i = 0; i < MAX_CONSTELLATION_SLOTS; i += 1) {
    slots.push({
      templateIdx: (start + i) % count,
      generation: 0,
    });
  }
  return slots;
}

const SLOT_INITIAL_PHASE = [0.46, 0.02, 0.72, 0.24, 0.6, 0.14];

/**
 * Renders the living embroidered night sky across the viewport:
 * - Far twinkling seed-stitch star dust
 * - Mid cross-stitched pin stars, living constellations that stitch & unthread,
 *   lunar phase embroidered in theme accent thread, and curved thread meteors
 * - Subtle depth parallax synchronized with month navigation
 */
export function SkyAmbient({ monthKey, today }) {
  const { theme } = useTheme();
  const ambient = theme.animation?.ambient;
  const { colors } = theme;
  const svgUid = useId();

  const farLayerRef = useRef(null);
  const midLayerRef = useRef(null);
  const prevMonthKeyRef = useRef(monthKey);
  const parallaxAnimsRef = useRef([]);

  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 390,
    height: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));
  const [shootingStar, setShootingStar] = useState(null);
  const monthSeed = getStarSeed(monthKey || '2026-12');
  const [slotCycles, setSlotCycles] = useState(() => buildInitialSlots(monthSeed));

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    let timer = null;
    const handleResize = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        setViewport({
          width: window.innerWidth,
          height: window.innerHeight,
        });
      }, 120);
    };
    window.addEventListener('resize', handleResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const handleSlotComplete = (slotIndex) => {
    setSlotCycles((prev) => {
      const usedByOthers = new Set(
        prev.filter((_, idx) => idx !== slotIndex).map((item) => item.templateIdx),
      );
      const count = CONSTELLATION_TEMPLATES.length;
      const current = prev[slotIndex];
      let nextIdx = (current.templateIdx + 3) % count;
      for (let step = 1; step <= count; step += 1) {
        const candidate = (current.templateIdx + step * 3) % count;
        if (candidate !== current.templateIdx && !usedByOthers.has(candidate)) {
          nextIdx = candidate;
          break;
        }
      }
      return prev.map((item, idx) =>
        idx === slotIndex
          ? { templateIdx: nextIdx, generation: item.generation + 1 }
          : item,
      );
    });
  };

  // Smooth horizontal parallax glide across depth layers when switching months
  useLayoutEffect(() => {
    const prevMonth = prevMonthKeyRef.current;
    prevMonthKeyRef.current = monthKey;
    if (!prevMonth || prevMonth === monthKey) return;

    const parallaxDepth = ambient?.parallaxDepth ?? 1;
    if (parallaxDepth <= 0) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reducedMotion) return;

    for (const anim of parallaxAnimsRef.current) {
      anim.cancel();
    }
    parallaxAnimsRef.current = [];

    const dir = compareMonthKeys(monthKey, prevMonth) < 0 ? -1 : 1;
    const farShift = Math.round(dir * 20 * parallaxDepth);
    const midShift = Math.round(dir * 44 * parallaxDepth);

    if (farLayerRef.current && typeof farLayerRef.current.animate === 'function') {
      parallaxAnimsRef.current.push(
        farLayerRef.current.animate(
          [
            { transform: `translate3d(${farShift}px, 0, 0)` },
            { transform: 'translate3d(0, 0, 0)' },
          ],
          {
            duration: 520,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'none',
          },
        ),
      );
    }

    if (midLayerRef.current && typeof midLayerRef.current.animate === 'function') {
      parallaxAnimsRef.current.push(
        midLayerRef.current.animate(
          [
            { transform: `translate3d(${midShift}px, 0, 0)` },
            { transform: 'translate3d(0, 0, 0)' },
          ],
          {
            duration: 460,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'none',
          },
        ),
      );
    }
  }, [ambient?.parallaxDepth, monthKey]);

  const skyLayers = useMemo(() => {
    if (!ambient) {
      return {
        farStars: [],
        midStars: [],
        constellations: [],
        moon: null,
      };
    }

    const generator = rough.generator();
    const { width, height } = viewport;

    const starfield = buildStarfield(
      width,
      height,
      monthSeed,
      ambient.starfieldCount ?? 42,
    );

    const constellations = [];
    if (ambient.constellations) {
      const zones = getConstellationZones(width, height);
      const minOp = ambient.constellationOpacityMin ?? 0.16;
      const maxOp = ambient.constellationOpacityMax ?? 0.38;
      const cycleSec = Math.round((ambient.constellationCycleMs ?? 30000) / 1000);
      const scaleMultiplier = width >= 900 ? 1.15 : 0.96;

      zones.forEach((zone, slotIndex) => {
        const cycle = slotCycles[slotIndex] ?? {
          templateIdx: slotIndex % CONSTELLATION_TEMPLATES.length,
          generation: 0,
        };
        const template =
          CONSTELLATION_TEMPLATES[cycle.templateIdx % CONSTELLATION_TEMPLATES.length];
        const seed = monthSeed + slotIndex * 131 + cycle.generation * 401;
        const initialDelaySec =
          cycle.generation === 0
            ? -(SLOT_INITIAL_PHASE[slotIndex % SLOT_INITIAL_PHASE.length] * cycleSec)
            : 0;

        const instance = buildConstellationInstance({
          template,
          zone,
          seed,
          scaleMultiplier,
          minOp,
          maxOp,
          cycleSec,
          initialDelaySec,
          instanceId: `s${slotIndex}-g${cycle.generation}`,
        });

        const edgeRenderList = instance.edges.map((edge, eIdx) => {
          const drawable = generator.line(
            edge.from.x,
            edge.from.y,
            edge.to.x,
            edge.to.y,
            {
              seed: seed + eIdx * 17,
              roughness: 1.45,
              bowing: 1.2,
              stroke: colors.threadSoft,
              strokeWidth: instance.strokeWidth,
              disableMultiStroke: true,
            },
          );
          const staggerStep =
            instance.edges.length > 1
              ? Math.min(0.45, 2.2 / instance.edges.length)
              : 0;

          return {
            index: eIdx,
            paths: generator.toPaths(drawable),
            delayOffsetSec: Number((eIdx * staggerStep).toFixed(2)),
          };
        });

        constellations.push({
          ...instance,
          slotIndex,
          maskId: `${svgUid}-mask-${slotIndex}-${cycle.generation}`,
          edgeRenderList,
        });
      });
    }

    let moon = null;
    if (ambient.moonPhase) {
      const colW = Math.min(width, 460);
      const colRight = (width + colW) / 2;
      const mx =
        width >= 600
          ? Math.round(Math.min(width - 64, colRight + 78))
          : Math.round(width - 42);
      const my = width >= 600 ? 94 : 104;
      const radius = width >= 600 ? 18 : 15;

      const accent = colors[ambient.accentColorToken] ?? colors.threadGold;
      const moonDate = getMoonDateForMonth(monthKey, today);
      const phaseInfo = getMoonPhase(moonDate);

      const earthshineDrawable = generator.circle(mx, my, radius * 2, {
        seed: monthSeed + 81,
        roughness: 1.1,
        bowing: 0.9,
        stroke: accent,
        strokeWidth: 0.85,
        disableMultiStroke: true,
      });

      const litPts = buildMoonLitPolygon(mx, my, radius, phaseInfo.phase, 14);
      const litPaths = litPts
        ? generator.toPaths(
            generator.polygon(litPts, {
              seed: monthSeed + 85,
              roughness: 1.15,
              bowing: 0.9,
              stroke: accent,
              strokeWidth: 1.05,
              fill: accent,
              fillStyle: 'hachure',
              hachureGap: 4.2,
              fillWeight: 0.65,
              disableMultiStroke: true,
            }),
          )
        : [];

      moon = {
        mx,
        my,
        phaseName: phaseInfo.name,
        earthshinePaths: generator.toPaths(earthshineDrawable),
        litPaths,
        accentColor: accent,
      };
    }

    return {
      farStars: starfield.far,
      midStars: starfield.mid,
      constellations,
      moon,
    };
  }, [ambient, colors, monthKey, monthSeed, slotCycles, svgUid, today, viewport]);

  // Curved Rough.js thread shooting stars sweeping across the viewport
  useEffect(() => {
    if (!ambient?.shootingStars) return undefined;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reducedMotion) return undefined;

    let cycleTimer;
    let clearTimer;
    let counter = 0;
    const generator = rough.generator();

    const minDur = ambient.shootingStarMinDurationMs ?? 1800;
    const maxDur = ambient.shootingStarMaxDurationMs ?? 2900;
    const colorTokens = ambient.shootingStarColorTokens ?? [
      'thread',
      'threadGold',
      'threadSoft',
    ];

    const launchStreak = () => {
      if (document.visibilityState === 'hidden') {
        scheduleNext(ambient.shootingStarIntervalMs ?? 9500);
        return;
      }

      counter += 1;
      const s = monthSeed + counter * 37;
      const w = viewport.width;
      const h = viewport.height;
      const goingLeft = seededUnit(s, 10) > 0.52;
      const slope = 0.16 + seededUnit(s, 4) * 0.34;
      const angle = goingLeft ? Math.PI - slope : slope;

      const x1 = goingLeft
        ? Math.round(w * (0.45 + seededUnit(s, 1) * 0.48))
        : Math.round(w * (0.06 + seededUnit(s, 1) * 0.45));
      const y1 = Math.round(32 + seededUnit(s, 2) * (h * 0.42));
      const length = Math.round(120 + seededUnit(s, 3) * 115);

      const x2 = Math.round(x1 + Math.cos(angle) * length);
      const y2 = Math.round(y1 + Math.sin(angle) * length);
      const bow = (seededUnit(s, 8) > 0.5 ? 1 : -1) * (10 + seededUnit(s, 9) * 12);
      const midX = Math.round((x1 + x2) / 2);
      const midY = Math.round((y1 + y2) / 2 - bow);

      const curveDrawable = generator.curve(
        [
          [x1, y1],
          [midX, midY],
          [x2, y2],
        ],
        {
          seed: s,
          roughness: 1.05,
          bowing: 0.8,
          disableMultiStroke: true,
        },
      );
      const curvePaths = generator.toPaths(curveDrawable);
      const durationMs = Math.round(minDur + seededUnit(s, 6) * (maxDur - minDur));
      const strokeWidth = Number((0.95 + seededUnit(s, 7) * 0.5).toFixed(2));
      const colorToken = colorTokens[counter % colorTokens.length];

      setShootingStar({
        id: counter,
        paths: curvePaths,
        durationMs,
        strokeWidth,
        colorToken,
      });

      clearTimer = setTimeout(() => {
        setShootingStar(null);
      }, durationMs + 160);

      const base = ambient.shootingStarIntervalMs ?? 9500;
      const jitter = (seededUnit(s, 5) - 0.5) * 4600;
      scheduleNext(Math.max(4600, base + jitter));
    };

    const scheduleNext = (delayMs) => {
      clearTimeout(cycleTimer);
      cycleTimer = setTimeout(launchStreak, delayMs);
    };

    scheduleNext(2600);

    return () => {
      clearTimeout(cycleTimer);
      clearTimeout(clearTimer);
    };
  }, [
    ambient?.shootingStarColorTokens,
    ambient?.shootingStarIntervalMs,
    ambient?.shootingStarMaxDurationMs,
    ambient?.shootingStarMinDurationMs,
    ambient?.shootingStars,
    monthSeed,
    viewport.height,
    viewport.width,
  ]);

  if (!ambient) return null;

  const shootingColor = shootingStar
    ? (colors[shootingStar.colorToken] ?? colors.thread)
    : colors.thread;

  return (
    <div className="sky-ambient" aria-hidden="true">
      <svg
        className="sky-ambient__svg"
        viewBox={`0 0 ${viewport.width} ${viewport.height}`}
        preserveAspectRatio="none"
        focusable="false"
      >
        <defs>
          {skyLayers.constellations.map((group) => (
            <mask
              key={group.maskId}
              id={group.maskId}
              maskUnits="userSpaceOnUse"
              x="-120"
              y="-120"
              width={viewport.width + 240}
              height={viewport.height + 240}
            >
              {group.edgeRenderList.map((edge) =>
                edge.paths.map((info, pIdx) => (
                  <path
                    key={`me-${edge.index}-${pIdx}`}
                    className="sky-ambient__mask-edge"
                    d={info.d}
                    pathLength="100"
                    fill="none"
                    stroke="white"
                    strokeWidth="10"
                    strokeLinecap="round"
                    style={{
                      '--edge-dur': `${group.lifeDurSec}s`,
                      '--edge-delay': `${group.initialDelaySec + edge.delayOffsetSec}s`,
                    }}
                  />
                )),
              )}
            </mask>
          ))}
        </defs>

        <g ref={farLayerRef} className="sky-ambient__layer sky-ambient__layer--far">
          {skyLayers.farStars.map((dot) => (
            <circle
              key={dot.id}
              className="sky-ambient__twinkle"
              cx={dot.x}
              cy={dot.y}
              r={dot.r}
              fill={colors.threadSoft}
              style={{
                '--twinkle-min': dot.minOpacity,
                '--twinkle-max': dot.maxOpacity,
                '--twinkle-dur': `${dot.twinkleDurSec}s`,
                '--twinkle-delay': `${dot.twinkleDelaySec}s`,
              }}
            />
          ))}
        </g>

        <g ref={midLayerRef} className="sky-ambient__layer sky-ambient__layer--mid">
          {skyLayers.midStars.map((cross) => {
            const starColor = colors[cross.colorToken] ?? colors.threadSoft;
            const arm = cross.arm;
            const d = `M ${-arm} 0 L ${arm} 0 M 0 ${-arm * 1.15} L 0 ${arm * 1.15}`;
            return (
              <path
                key={cross.id}
                className="sky-ambient__twinkle"
                d={d}
                transform={`translate(${cross.x} ${cross.y}) rotate(${cross.tiltDeg})`}
                fill="none"
                stroke={starColor}
                strokeWidth="0.95"
                strokeLinecap="round"
                style={{
                  '--twinkle-min': cross.minOpacity,
                  '--twinkle-max': cross.maxOpacity,
                  '--twinkle-dur': `${cross.twinkleDurSec}s`,
                  '--twinkle-delay': `${cross.twinkleDelaySec}s`,
                }}
              />
            );
          })}

          {skyLayers.constellations.map((group) => (
            <g
              key={group.instanceId}
              className="sky-ambient__constellation"
              style={{
                '--constellation-base-op': group.baseOpacity,
                '--constellation-dur': `${group.lifeDurSec}s`,
                '--constellation-delay': `${group.initialDelaySec}s`,
              }}
              onAnimationEnd={(event) => {
                if (
                  event.target === event.currentTarget &&
                  event.animationName === 'constellation-slot-life'
                ) {
                  handleSlotComplete(group.slotIndex);
                }
              }}
            >
              <g mask={`url(#${group.maskId})`}>
                {group.edgeRenderList.map((edge) =>
                  edge.paths.map((info, pIdx) => (
                    <path
                      key={`ce-${edge.index}-${pIdx}`}
                      d={info.d}
                      fill="none"
                      stroke={info.stroke || colors.threadSoft}
                      strokeWidth={group.strokeWidth}
                      strokeDasharray="2.5 5.5"
                      strokeLinecap="round"
                    />
                  )),
                )}
              </g>

              {group.nodes.map((node, nIdx) => {
                const nodeColor =
                  node.weight === 'anchor' && group.isHero
                    ? colors.threadGold
                    : node.weight === 'anchor' || node.weight === 'mid'
                      ? colors.thread
                      : colors.threadSoft;

                if (node.weight === 'dim') {
                  return (
                    <circle
                      key={`cn-${nIdx}`}
                      className="sky-ambient__twinkle"
                      cx={node.x}
                      cy={node.y}
                      r="1.35"
                      fill={nodeColor}
                      style={{
                        '--twinkle-min': 0.32,
                        '--twinkle-max': 0.85,
                        '--twinkle-dur': `${node.twinkleDurSec}s`,
                        '--twinkle-delay': `${node.twinkleDelaySec}s`,
                      }}
                    />
                  );
                }

                const armV = node.weight === 'anchor' ? 4.8 : 3.1;
                const armH = node.weight === 'anchor' ? 3.5 : 2.3;
                const tilt = Math.round((seededUnit(node.seed, 3) - 0.5) * 32);

                return (
                  <g
                    key={`cn-${nIdx}`}
                    className="sky-ambient__twinkle"
                    transform={`translate(${node.x} ${node.y}) rotate(${tilt})`}
                    style={{
                      '--twinkle-min': node.weight === 'anchor' ? 0.58 : 0.42,
                      '--twinkle-max': 0.98,
                      '--twinkle-dur': `${node.twinkleDurSec}s`,
                      '--twinkle-delay': `${node.twinkleDelaySec}s`,
                    }}
                  >
                    <path
                      d={`M ${-armH} 0 L ${armH} 0 M 0 ${-armV} L 0 ${armV}`}
                      fill="none"
                      stroke={nodeColor}
                      strokeWidth={node.weight === 'anchor' ? 1.15 : 0.9}
                      strokeLinecap="round"
                    />
                    <circle
                      cx="0"
                      cy="0"
                      r={node.weight === 'anchor' ? 1.45 : 1.05}
                      fill={nodeColor}
                    />
                  </g>
                );
              })}
            </g>
          ))}

          {skyLayers.moon ? (
            <g
              className="sky-ambient__moon"
              transform={`rotate(-14 ${skyLayers.moon.mx} ${skyLayers.moon.my})`}
            >
              <g opacity="0.16">
                {skyLayers.moon.earthshinePaths.map((info, idx) => (
                  <path
                    key={`moon-earth-${idx}`}
                    d={info.d}
                    fill="none"
                    stroke={info.stroke || skyLayers.moon.accentColor}
                    strokeWidth={info.strokeWidth || 0.85}
                    strokeDasharray="2.5 3.5"
                    strokeLinecap="round"
                  />
                ))}
              </g>
              <g opacity="0.44">
                {skyLayers.moon.litPaths.map((info, idx) => (
                  <path
                    key={`moon-lit-${idx}`}
                    d={info.d}
                    fill="none"
                    stroke={info.stroke || skyLayers.moon.accentColor}
                    strokeWidth={info.strokeWidth || 0.95}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
              </g>
            </g>
          ) : null}

          {shootingStar && ambient.shootingStars ? (
            <g key={shootingStar.id} className="sky-ambient__shooting-star-group">
              {shootingStar.paths.map((info, idx) => (
                <g key={`meteor-${idx}`}>
                  <path
                    className="sky-ambient__shooting-tail"
                    d={info.d}
                    pathLength="100"
                    fill="none"
                    stroke={shootingColor}
                    strokeWidth={Math.max(0.75, shootingStar.strokeWidth * 0.72)}
                    strokeDasharray="2 5"
                    strokeLinecap="round"
                    style={{ '--meteor-duration': `${shootingStar.durationMs}ms` }}
                  />
                  <path
                    className="sky-ambient__shooting-star"
                    d={info.d}
                    pathLength="100"
                    fill="none"
                    stroke={shootingColor}
                    strokeWidth={shootingStar.strokeWidth}
                    strokeLinecap="round"
                    style={{ '--meteor-duration': `${shootingStar.durationMs}ms` }}
                  />
                </g>
              ))}
            </g>
          ) : null}
        </g>
      </svg>
    </div>
  );
}
