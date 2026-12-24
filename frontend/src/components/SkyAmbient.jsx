import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import rough from 'roughjs';
import { ensureVisibleInkColor } from '../lib/colorContrast.js';
import { compareMonthKeys } from '../lib/keepsakeDate.js';
import {
  buildMotionScene,
  buildPeriodicMotionEvent,
  resolveAmbientMotion,
} from '../lib/skyAnimations.js';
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
import {
  buildBotanicalScene,
  buildCocoaHearthScene,
} from '../lib/skyMotifs.js';
import {
  buildThemedDecorationScene,
  EXTENDED_DECORATION_KINDS,
} from '../lib/skyDecorations.js';
import {
  buildStickerRoughPaths,
  resolveScrapbookColor,
} from '../lib/stickers.js';
import { useTheme } from '../themes/useTheme.js';
import './SkyAmbient.css';

const MAX_CONSTELLATION_SLOTS = 6;
const MAX_MOTIF_SLOTS = 6;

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

function buildInitialMotifSlots(monthSeed) {
  const slots = [];
  for (let i = 0; i < MAX_MOTIF_SLOTS; i += 1) {
    slots.push({
      templateIdx: Math.abs(monthSeed) + i * 2,
      generation: 0,
    });
  }
  return slots;
}

const SLOT_INITIAL_PHASE = [0.46, 0.02, 0.72, 0.24, 0.6, 0.14];

/**
 * Renders the living embroidered cloth decorations and decoupled background
 * animations (10 reusable atmospheres) with gentle month-switch parallax.
 */
export function SkyAmbient({ monthKey, today }) {
  const { theme, ambientMotionOverride } = useTheme();
  const ambient = theme.animation?.ambient;
  const activeMotion = resolveAmbientMotion(ambient, ambientMotionOverride);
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
  const [periodicEvent, setPeriodicEvent] = useState(null);
  const monthSeed = getStarSeed(monthKey || '2026-12');
  const [slotCycles, setSlotCycles] = useState(() => buildInitialSlots(monthSeed));
  const [motifSlotCycles, setMotifSlotCycles] = useState(() =>
    buildInitialMotifSlots(monthSeed),
  );

  const handleMotifSlotComplete = (slotIndex) => {
    setMotifSlotCycles((prev) =>
      prev.map((item, idx) =>
        idx === slotIndex
          ? { templateIdx: item.templateIdx + 3, generation: item.generation + 1 }
          : item,
      ),
    );
  };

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
        kind: null,
        farStars: [],
        midStars: [],
        constellations: [],
        moon: null,
        botanicalScene: null,
        cocoaScene: null,
        customScene: null,
        themedScene: null,
      };
    }

    const generator = rough.generator();
    const { width, height } = viewport;
    const ambientKind = ambient.kind || 'stitched-night-sky';

    if (ambientKind === 'pressed-botanicals') {
      const scene = buildBotanicalScene(
        width,
        height,
        monthSeed,
        ambient,
        motifSlotCycles,
      );
      const accent = colors[ambient.accentColorToken] ?? colors.threadGold;

      const renderedBotanicals = scene.botanicals.map((bot) => {
        const stemColor = bot.isHero ? colors.thread : colors.threadSoft;
        const stemPaths = generator.toPaths(
          generator.curve(bot.stemPts, {
            seed: bot.seed,
            roughness: 1.25,
            bowing: 0.9,
            stroke: stemColor,
            strokeWidth: bot.isHero ? 1.2 : 1.0,
            disableMultiStroke: true,
          }),
        );

        const leafPaths = bot.leaves.flatMap((leaf, lIdx) =>
          generator.toPaths(
            generator.polygon(leaf.pts, {
              seed: bot.seed + 13 + lIdx * 7,
              roughness: 1.15,
              bowing: 0.85,
              stroke: stemColor,
              strokeWidth: 0.95,
              fill: leaf.filled ? (bot.isHero ? accent : colors.threadSoft) : 'none',
              fillStyle: 'hachure',
              hachureGap: 3.8,
              fillWeight: 0.55,
              disableMultiStroke: true,
            }),
          ),
        );

        const berryStemPaths = (bot.berries ?? []).flatMap((berry, bIdx) =>
          generator.toPaths(
            generator.line(berry.stem[0][0], berry.stem[0][1], berry.stem[1][0], berry.stem[1][1], {
              seed: bot.seed + 51 + bIdx * 5,
              roughness: 1.0,
              stroke: stemColor,
              strokeWidth: 0.9,
              disableMultiStroke: true,
            }),
          ),
        );

        return { ...bot, stemPaths, leafPaths, berryStemPaths, berryColor: accent };
      });

      const emblemPaths = scene.emblem.petals.flatMap((petal, pIdx) =>
        generator.toPaths(
          generator.polygon(petal.pts, {
            seed: monthSeed + 311 + pIdx * 11,
            roughness: 1.1,
            bowing: 0.7,
            stroke: accent,
            strokeWidth: 0.95,
            fill: pIdx % 2 === 0 ? accent : 'none',
            fillStyle: 'hachure',
            hachureGap: 4,
            fillWeight: 0.5,
            disableMultiStroke: true,
          }),
        ),
      );

      return {
        kind: 'pressed-botanicals',
        farStars: [],
        midStars: [],
        constellations: [],
        moon: null,
        botanicalScene: {
          botanicals: renderedBotanicals,
          emblem: { ...scene.emblem, paths: emblemPaths, accentColor: accent },
          farFlecks: scene.farFlecks,
        },
        cocoaScene: null,
        customScene: null,
        themedScene: null,
      };
    }

    if (ambientKind === 'cocoa-hearth') {
      const scene = buildCocoaHearthScene(
        width,
        height,
        monthSeed,
        ambient,
        motifSlotCycles,
      );
      const accent = colors[ambient.accentColorToken] ?? colors.threadGold;

      const renderedMotifs = scene.motifs.map((motif) => {
        if (motif.kind === 'candy-cane') {
          const { leftRail, rightRail, bottomCap, tipCap, stripes } = motif.geometry;
          const outlinePaths = [
            ...generator.toPaths(
              generator.curve(leftRail, {
                seed: motif.seed,
                roughness: 1.15,
                bowing: 0.7,
                stroke: colors.thread,
                strokeWidth: 1.2,
                disableMultiStroke: true,
              }),
            ),
            ...generator.toPaths(
              generator.curve(rightRail, {
                seed: motif.seed + 5,
                roughness: 1.15,
                bowing: 0.7,
                stroke: colors.thread,
                strokeWidth: 1.2,
                disableMultiStroke: true,
              }),
            ),
            ...generator.toPaths(
              generator.line(bottomCap[0][0], bottomCap[0][1], bottomCap[1][0], bottomCap[1][1], {
                seed: motif.seed + 9,
                roughness: 1.0,
                stroke: colors.thread,
                strokeWidth: 1.15,
                disableMultiStroke: true,
              }),
            ),
            ...generator.toPaths(
              generator.line(tipCap[0][0], tipCap[0][1], tipCap[1][0], tipCap[1][1], {
                seed: motif.seed + 11,
                roughness: 1.0,
                stroke: colors.thread,
                strokeWidth: 1.15,
                disableMultiStroke: true,
              }),
            ),
          ];

          const stripePaths = stripes.flatMap((seg, sIdx) =>
            generator.toPaths(
              generator.line(seg.x1, seg.y1, seg.x2, seg.y2, {
                seed: motif.seed + 23 + sIdx * 3,
                roughness: 0.9,
                stroke: accent,
                strokeWidth: 2.35,
                disableMultiStroke: true,
              }),
            ),
          );

          return { ...motif, outlinePaths, stripePaths, accentColor: accent };
        }

        if (motif.kind === 'cinnamon-bundle') {
          const stickPaths = motif.geometry.sticks.flatMap((poly, sIdx) =>
            generator.toPaths(
              generator.polygon(poly, {
                seed: motif.seed + sIdx * 9,
                roughness: 1.15,
                bowing: 0.65,
                stroke: colors.thread,
                strokeWidth: 1.1,
                fill: colors.threadSoft,
                fillStyle: 'hachure',
                hachureGap: 3.4,
                fillWeight: 0.6,
                disableMultiStroke: true,
              }),
            ),
          );
          const twinePaths = [
            ...generator.toPaths(
              generator.line(
                motif.geometry.twineLoop[0][0],
                motif.geometry.twineLoop[0][1],
                motif.geometry.twineLoop[1][0],
                motif.geometry.twineLoop[1][1],
                {
                  seed: motif.seed + 25,
                  roughness: 0.95,
                  stroke: accent,
                  strokeWidth: 1.5,
                  disableMultiStroke: true,
                },
              ),
            ),
            ...generator.toPaths(
              generator.polygon(motif.geometry.bowLeft, {
                seed: motif.seed + 27,
                roughness: 1.0,
                stroke: accent,
                strokeWidth: 1.05,
                disableMultiStroke: true,
              }),
            ),
            ...generator.toPaths(
              generator.polygon(motif.geometry.bowRight, {
                seed: motif.seed + 29,
                roughness: 1.0,
                stroke: accent,
                strokeWidth: 1.05,
                disableMultiStroke: true,
              }),
            ),
          ];
          return { ...motif, stickPaths, twinePaths, accentColor: accent };
        }

        if (motif.kind === 'peppermint-sweet') {
          const circlePaths = generator.toPaths(
            generator.circle(0, 0, motif.geometry.radius * 2, {
              seed: motif.seed + 3,
              roughness: 1.1,
              stroke: colors.thread,
              strokeWidth: 1.15,
              disableMultiStroke: true,
            }),
          );
          const swirlPaths = motif.geometry.spokes.flatMap((pts, sIdx) =>
            generator.toPaths(
              generator.curve(pts, {
                seed: motif.seed + 11 + sIdx * 3,
                roughness: 0.9,
                stroke: accent,
                strokeWidth: 1.6,
                disableMultiStroke: true,
              }),
            ),
          );
          const wrapperPaths = [
            ...generator.toPaths(
              generator.polygon(motif.geometry.wrapLeft, {
                seed: motif.seed + 31,
                roughness: 1.1,
                stroke: colors.threadSoft,
                strokeWidth: 1.0,
                disableMultiStroke: true,
              }),
            ),
            ...generator.toPaths(
              generator.polygon(motif.geometry.wrapRight, {
                seed: motif.seed + 35,
                roughness: 1.1,
                stroke: colors.threadSoft,
                strokeWidth: 1.0,
                disableMultiStroke: true,
              }),
            ),
          ];
          return { ...motif, circlePaths, swirlPaths, wrapperPaths, accentColor: accent };
        }

        const starPaths = motif.geometry.segments.flatMap((seg, sIdx) =>
          generator.toPaths(
            generator.line(seg.x1, seg.y1, seg.x2, seg.y2, {
              seed: motif.seed + sIdx * 5,
              roughness: 1.05,
              stroke: seg.main ? colors.thread : colors.threadSoft,
              strokeWidth: seg.main ? 1.15 : 0.9,
              disableMultiStroke: true,
            }),
          ),
        );

        return { ...motif, starPaths };
      });

      const mugBodyOutline = generator.toPaths(
        generator.polygon(scene.mug.bodyPts, {
          seed: monthSeed + 401,
          roughness: 1.15,
          bowing: 0.7,
          stroke: colors.thread,
          strokeWidth: 1.35,
          fill: colors.clothLight,
          fillStyle: 'hachure',
          hachureGap: 3.8,
          fillWeight: 0.7,
          disableMultiStroke: true,
        }),
      );

      const mugBodyBasePoints = scene.mug.bodyPts.map(([x, y]) => `${x},${y}`).join(' ');

      const mugHandlePaths = generator.toPaths(
        generator.curve(scene.mug.handlePts, {
          seed: monthSeed + 405,
          roughness: 1.05,
          bowing: 0.6,
          stroke: colors.thread,
          strokeWidth: 1.5,
          disableMultiStroke: true,
        }),
      );

      const mugRimPaths = generator.toPaths(
        generator.ellipse(
          scene.mug.rimCenter[0],
          scene.mug.rimCenter[1],
          scene.mug.rimRx * 2,
          scene.mug.rimRy * 2,
          {
            seed: monthSeed + 409,
            roughness: 1.0,
            stroke: colors.thread,
            strokeWidth: 1.25,
            disableMultiStroke: true,
          },
        ),
      );

      const mugCocoaPaths = generator.toPaths(
        generator.polygon(scene.mug.cocoaPts, {
          seed: monthSeed + 413,
          roughness: 0.9,
          stroke: 'none',
          fill: colors.thread,
          fillStyle: 'solid',
          disableMultiStroke: true,
        }),
      ).filter((p) => p.fill && p.fill !== 'none');

      const mugFrontMarkPaths = generator.toPaths(
        generator.polygon(scene.mug.frontMark, {
          seed: monthSeed + 417,
          roughness: 0.95,
          stroke: accent,
          strokeWidth: 1.1,
          fill: accent,
          fillStyle: 'hachure',
          hachureGap: 2.8,
          disableMultiStroke: true,
        }),
      );

      const wispList = scene.mug.wisps.map((wisp, wIdx) => ({
        ...wisp,
        id: `steam-${wIdx}`,
        paths: generator.toPaths(
          generator.curve(wisp.pts, {
            seed: monthSeed + 421 + wIdx * 13,
            roughness: 1.05,
            bowing: 0.85,
            stroke: colors.threadSoft,
            strokeWidth: 1.15,
            disableMultiStroke: true,
          }),
        ),
      }));

      return {
        kind: 'cocoa-hearth',
        farStars: [],
        midStars: [],
        constellations: [],
        moon: null,
        botanicalScene: null,
        cocoaScene: {
          motifs: renderedMotifs,
          mug: {
            cx: scene.mug.cx,
            cy: scene.mug.cy,
            bodyBasePoints: mugBodyBasePoints,
            bodyPaths: mugBodyOutline,
            handlePaths: mugHandlePaths,
            rimPaths: mugRimPaths,
            cocoaPaths: mugCocoaPaths,
            marshmallows: scene.mug.marshmallows,
            frontMarkPaths: mugFrontMarkPaths,
            wisps: wispList,
          },
          snowFlecks: scene.snowFlecks,
        },
        customScene: null,
        themedScene: null,
      };
    }

    if (ambientKind === 'custom-canvas') {
      const widthScale = Math.max(0.9, Math.min(1.5, Math.min(width, height) / 360));
      const stickerScaleBase = Math.max(0.9, Math.min(1.35, Math.min(width, height) / 390));
      const accent = ensureVisibleInkColor(
        colors[ambient.accentColorToken] ?? colors.threadGold,
        colors.cloth,
        3.4,
      );

      const strokes = (ambient.customStrokes ?? []).map((stroke) => {
        const strokeColor = resolveScrapbookColor(stroke.color, colors, {
          backgroundHex: colors.cloth,
          minContrast: 3.4,
        });
        const pts = stroke.points.map(([x, y]) => [
          Math.round((x / 100) * width * 10) / 10,
          Math.round((y / 100) * height * 10) / 10,
        ]);
        const scaledWidth = Number((stroke.width * widthScale).toFixed(2));
        if (pts.length === 1) {
          return {
            id: stroke.id,
            color: strokeColor,
            dot: { cx: pts[0][0], cy: pts[0][1], r: Math.max(1.5, scaledWidth * 0.72) },
            paths: [],
          };
        }
        const drawable = generator.curve(pts, {
          seed: getStarSeed(stroke.id),
          roughness: 1.05,
          bowing: 0.75,
          stroke: strokeColor,
          strokeWidth: scaledWidth,
          disableMultiStroke: true,
        });
        return {
          id: stroke.id,
          color: strokeColor,
          dot: null,
          paths: generator.toPaths(drawable).map((info) => ({
            d: info.d,
            stroke: info.stroke || strokeColor,
            strokeWidth: info.strokeWidth || scaledWidth,
          })),
        };
      });

      const stickers = (ambient.customStickers ?? []).map((sticker, idx) => {
        const seed = getStarSeed(sticker.id);
        const stickerColor = resolveScrapbookColor(sticker.color, colors, {
          backgroundHex: colors.cloth,
          minContrast: 3.4,
        });
        const built = buildStickerRoughPaths(generator, sticker.kind, {
          size: Math.round(30 * sticker.scale * stickerScaleBase),
          color: stickerColor,
          accentColor: accent,
          seed,
        });
        return {
          id: sticker.id,
          x: Math.round((sticker.x / 100) * width),
          y: Math.round((sticker.y / 100) * height),
          tiltDeg: sticker.tiltDeg,
          swayDeg: Number((1.4 + seededUnit(seed, 1) * 1.8).toFixed(2)),
          swayDurSec: Number((6.5 + seededUnit(seed, 2) * 5).toFixed(2)),
          swayDelaySec: Number((-(idx * 0.9) - seededUnit(seed, 3) * 3).toFixed(2)),
          built,
        };
      });

      return {
        kind: 'custom-canvas',
        farStars: [],
        midStars: [],
        constellations: [],
        moon: null,
        botanicalScene: null,
        cocoaScene: null,
        customScene: { strokes, stickers },
        themedScene: null,
      };
    }

    if (EXTENDED_DECORATION_KINDS.has(ambientKind)) {
      const themedScene = buildThemedDecorationScene(
        ambientKind,
        width,
        height,
        monthSeed,
        ambient,
        motifSlotCycles,
        generator,
        colors,
      );
      return {
        kind: ambientKind,
        farStars: [],
        midStars: [],
        constellations: [],
        moon: null,
        botanicalScene: null,
        cocoaScene: null,
        customScene: null,
        themedScene,
      };
    }

    if (!ambient || ambientKind === 'none') {
      return {
        kind: 'none',
        farStars: [],
        midStars: [],
        constellations: [],
        moon: null,
        botanicalScene: null,
        cocoaScene: null,
        customScene: null,
        themedScene: null,
      };
    }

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
      kind: 'stitched-night-sky',
      farStars: starfield.far,
      midStars: starfield.mid,
      constellations,
      moon,
      botanicalScene: null,
      cocoaScene: null,
      customScene: null,
      themedScene: null,
    };
  }, [
    ambient,
    colors,
    monthKey,
    monthSeed,
    motifSlotCycles,
    slotCycles,
    svgUid,
    today,
    viewport,
  ]);

  const motionLayer = useMemo(() => {
    const raw = buildMotionScene(activeMotion, viewport.width, viewport.height, monthSeed);
    const generator = rough.generator();
    const accent = ensureVisibleInkColor(
      colors[ambient?.accentColorToken] ?? colors.threadGold,
      colors.cloth,
      3.2,
    );
    const soft = ensureVisibleInkColor(colors.threadSoft, colors.cloth, 2.8);

    if (raw.kind === 'hearth-embers') {
      const wisps = raw.wisps.map((w) => ({
        ...w,
        paths: generator.toPaths(
          generator.curve(w.pts, {
            seed: monthSeed + w.x,
            roughness: 1.05,
            bowing: 0.85,
            stroke: soft,
            strokeWidth: 1.1,
            disableMultiStroke: true,
          }),
        ),
      }));
      return { ...raw, wisps, accent, soft };
    }

    if (raw.kind === 'floating-lanterns') {
      const lanterns = raw.lanterns.map((lt) => {
        const hw = lt.w / 2;
        const hh = lt.h / 2;
        const body = generator.toPaths(
          generator.polygon(
            [
              [-hw * 0.72, -hh],
              [hw * 0.72, -hh],
              [hw, -hh * 0.3],
              [hw, hh * 0.35],
              [hw * 0.68, hh],
              [-hw * 0.68, hh],
              [-hw, hh * 0.35],
              [-hw, -hh * 0.3],
            ],
            {
              seed: lt.seed,
              roughness: 1.05,
              stroke: accent,
              strokeWidth: 1.05,
              fill: accent,
              fillStyle: 'hachure',
              hachureGap: 4,
              fillWeight: 0.45,
              disableMultiStroke: true,
            },
          ),
        );
        const tassel = generator.toPaths(
          generator.line(0, hh, 0, hh + 6.5, {
            seed: lt.seed + 9,
            roughness: 0.9,
            stroke: soft,
            strokeWidth: 0.85,
            disableMultiStroke: true,
          }),
        );
        return { ...lt, bodyPaths: body, tasselPaths: tassel };
      });
      return { ...raw, lanterns, accent, soft };
    }

    if (raw.kind === 'dandelion-seeds') {
      const seeds = raw.seeds.map((dd) => {
        const segs = [];
        for (let i = 0; i < 6; i += 1) {
          const a = -Math.PI * 0.9 + (i / 5) * Math.PI * 0.8;
          segs.push(
            ...generator.toPaths(
              generator.line(0, 0, Math.cos(a) * dd.size, Math.sin(a) * dd.size, {
                seed: dd.seed + i * 3,
                roughness: 0.9,
                stroke: soft,
                strokeWidth: 0.8,
                disableMultiStroke: true,
              }),
            ),
          );
        }
        segs.push(
          ...generator.toPaths(
            generator.line(0, 0, 0, dd.size * 1.35, {
              seed: dd.seed + 25,
              roughness: 0.9,
              stroke: soft,
              strokeWidth: 0.8,
              disableMultiStroke: true,
            }),
          ),
        );
        return { ...dd, paths: segs };
      });
      return { ...raw, seeds, accent, soft };
    }

    return { ...raw, accent, soft };
  }, [activeMotion, ambient?.accentColorToken, colors, monthSeed, viewport.height, viewport.width]);

  // Curved Rough.js thread shooting stars sweeping across any cloth using shooting-stars motion
  useEffect(() => {
    if (activeMotion !== 'shooting-stars') return undefined;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reducedMotion) return undefined;

    let cycleTimer;
    let clearTimer;
    let counter = 0;
    const generator = rough.generator();

    const minDur = ambient?.shootingStarMinDurationMs ?? 1800;
    const maxDur = ambient?.shootingStarMaxDurationMs ?? 2900;
    const colorTokens = ambient?.shootingStarColorTokens ?? [
      'thread',
      'threadGold',
      'threadSoft',
    ];

    const launchStreak = () => {
      if (document.visibilityState === 'hidden') {
        scheduleNext(ambient?.shootingStarIntervalMs ?? 9500);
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

      const base = ambient?.shootingStarIntervalMs ?? 9500;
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
    activeMotion,
    ambient?.shootingStarColorTokens,
    ambient?.shootingStarIntervalMs,
    ambient?.shootingStarMaxDurationMs,
    ambient?.shootingStarMinDurationMs,
    monthSeed,
    viewport.height,
    viewport.width,
  ]);

  // Periodic hero sweep events for petals, dandelion tufts, and rising embers
  useEffect(() => {
    if (
      activeMotion !== 'drifting-petals' &&
      activeMotion !== 'dandelion-seeds' &&
      activeMotion !== 'hearth-embers'
    ) {
      return undefined;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reducedMotion) return undefined;

    let cycleTimer;
    let clearTimer;
    let counter = 0;
    const generator = rough.generator();

    const launchEvent = () => {
      if (document.visibilityState === 'hidden') {
        scheduleNext(6000);
        return;
      }

      counter += 1;
      const spec = buildPeriodicMotionEvent(
        activeMotion,
        viewport.width,
        viewport.height,
        monthSeed + counter * 53,
      );
      if (!spec) return;

      const accent = ensureVisibleInkColor(
        colors[ambient?.accentColorToken] ?? colors.threadGold,
        colors.cloth,
        3.2,
      );
      const strokeColor = counter % 2 === 0 ? accent : colors.threadSoft;

      if (spec.kind === 'petal') {
        const paths = generator.toPaths(
          generator.polygon(spec.petalPts, {
            seed: spec.seed,
            roughness: 1.05,
            stroke: strokeColor,
            strokeWidth: 0.9,
            fill: strokeColor,
            fillStyle: 'hachure',
            hachureGap: 3,
            disableMultiStroke: true,
          }),
        );
        setPeriodicEvent({ id: `${activeMotion}-${counter}`, ...spec, paths, strokeColor });
      } else if (spec.kind === 'dandelion') {
        const paths = [];
        for (let i = 0; i < 6; i += 1) {
          const a = -Math.PI * 0.9 + (i / 5) * Math.PI * 0.8;
          paths.push(
            ...generator.toPaths(
              generator.line(0, 0, Math.cos(a) * spec.size, Math.sin(a) * spec.size, {
                seed: spec.seed + i * 3,
                roughness: 0.9,
                stroke: strokeColor,
                strokeWidth: 0.85,
                disableMultiStroke: true,
              }),
            ),
          );
        }
        paths.push(
          ...generator.toPaths(
            generator.line(0, 0, 0, spec.size * 1.4, {
              seed: spec.seed + 25,
              roughness: 0.9,
              stroke: strokeColor,
              strokeWidth: 0.85,
              disableMultiStroke: true,
            }),
          ),
        );
        setPeriodicEvent({ id: `${activeMotion}-${counter}`, ...spec, paths, strokeColor });
      } else if (spec.kind === 'ember-arc') {
        setPeriodicEvent({ id: `${activeMotion}-${counter}`, ...spec, color: accent });
      }

      clearTimer = setTimeout(() => {
        setPeriodicEvent(null);
      }, spec.durationMs + 200);

      const nextDelay = 4200 + Math.round(seededUnit(spec.seed, 12) * 3800);
      scheduleNext(spec.durationMs + nextDelay);
    };

    const scheduleNext = (delayMs) => {
      clearTimeout(cycleTimer);
      cycleTimer = setTimeout(launchEvent, delayMs);
    };

    scheduleNext(1800);

    return () => {
      clearTimeout(cycleTimer);
      clearTimeout(clearTimer);
    };
  }, [
    activeMotion,
    ambient?.accentColorToken,
    colors,
    monthSeed,
    viewport.height,
    viewport.width,
  ]);

  if (!ambient && activeMotion === 'none') return null;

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
          {motionLayer.kind === 'shooting-stars'
            ? (skyLayers.farStars.length > 0
                ? skyLayers.farStars
                : motionLayer.starfield.far
              ).map((dot) => (
                <circle
                  key={dot.id}
                  className="sky-ambient__twinkle"
                  cx={dot.x}
                  cy={dot.y}
                  r={dot.r}
                  fill={motionLayer.soft}
                  style={{
                    '--twinkle-min': dot.minOpacity,
                    '--twinkle-max': dot.maxOpacity,
                    '--twinkle-dur': `${dot.twinkleDurSec}s`,
                    '--twinkle-delay': `${dot.twinkleDelaySec}s`,
                  }}
                />
              ))
            : motionLayer.kind === 'drifting-petals'
              ? motionLayer.motes.map((fleck) =>
                  fleck.isDash ? (
                    <path
                      key={fleck.id}
                      className="sky-ambient__mote"
                      d={`M ${-fleck.size * 1.4} 0 L ${fleck.size * 1.4} 0`}
                      transform={`translate(${fleck.x} ${fleck.y}) rotate(${fleck.tiltDeg})`}
                      stroke={motionLayer.soft}
                      strokeWidth="0.95"
                      strokeLinecap="round"
                      style={{
                        '--mote-op': fleck.opacity,
                        '--mote-dx': `${fleck.driftDx}px`,
                        '--mote-dur': `${fleck.driftDurSec}s`,
                        '--mote-delay': `${fleck.driftDelaySec}s`,
                      }}
                    />
                  ) : (
                    <circle
                      key={fleck.id}
                      className="sky-ambient__mote"
                      cx={fleck.x}
                      cy={fleck.y}
                      r={fleck.isGoldMote ? fleck.size * 0.92 : fleck.size * 0.72}
                      fill={fleck.isGoldMote ? motionLayer.accent : motionLayer.soft}
                      style={{
                        '--mote-op': fleck.isGoldMote ? fleck.opacity * 1.15 : fleck.opacity,
                        '--mote-dx': `${fleck.driftDx}px`,
                        '--mote-dur': `${fleck.driftDurSec}s`,
                        '--mote-delay': `${fleck.driftDelaySec}s`,
                      }}
                    />
                  ),
                )
              : motionLayer.kind === 'soft-snow'
                ? motionLayer.flakes.map((snow) =>
                    snow.isCross ? (
                      <g
                        key={snow.id}
                        transform={`translate(${snow.x} ${snow.y}) rotate(${snow.tiltDeg})`}
                      >
                        <path
                          className="sky-ambient__snow"
                          d={`M ${-snow.size} 0 L ${snow.size} 0 M 0 ${-snow.size} L 0 ${snow.size}`}
                          stroke={motionLayer.soft}
                          strokeWidth="0.95"
                          strokeLinecap="round"
                          style={{
                            '--snow-op': snow.opacity,
                            '--snow-dx': `${snow.driftDx}px`,
                            '--snow-dy': `${snow.driftDy}px`,
                            '--snow-dur': `${snow.driftDurSec}s`,
                            '--snow-delay': `${snow.driftDelaySec}s`,
                          }}
                        />
                      </g>
                    ) : (
                      <circle
                        key={snow.id}
                        className="sky-ambient__snow"
                        cx={snow.x}
                        cy={snow.y}
                        r={snow.size}
                        fill={motionLayer.soft}
                        style={{
                          '--snow-op': snow.opacity,
                          '--snow-dx': `${snow.driftDx}px`,
                          '--snow-dy': `${snow.driftDy}px`,
                          '--snow-dur': `${snow.driftDurSec}s`,
                          '--snow-delay': `${snow.driftDelaySec}s`,
                        }}
                      />
                    ),
                  )
                : motionLayer.kind === 'fireflies'
                  ? motionLayer.fireflies.map((ff) => (
                      <g
                        key={ff.id}
                        className="sky-ambient__firefly"
                        style={{
                          '--ff-min': ff.minOp,
                          '--ff-max': ff.maxOp,
                          '--ff-dx': `${ff.dx}px`,
                          '--ff-dy': `${ff.dy}px`,
                          '--ff-dur': `${ff.durSec}s`,
                          '--ff-delay': `${ff.delaySec}s`,
                        }}
                      >
                        <circle
                          cx={ff.x}
                          cy={ff.y}
                          r={ff.r * 2.4}
                          fill={ff.isAccent ? motionLayer.accent : motionLayer.soft}
                          opacity="0.22"
                        />
                        <circle
                          cx={ff.x}
                          cy={ff.y}
                          r={ff.r}
                          fill={ff.isAccent ? motionLayer.accent : colors.thread}
                        />
                      </g>
                    ))
                  : motionLayer.kind === 'rain-threads'
                    ? (
                      <>
                        {motionLayer.drops.map((drop) => (
                          <line
                            key={drop.id}
                            className="sky-ambient__rain-drop"
                            x1={drop.x}
                            y1={drop.y}
                            x2={drop.x - drop.len * 0.14}
                            y2={drop.y + drop.len}
                            stroke={motionLayer.soft}
                            strokeWidth="1"
                            strokeDasharray="3 4"
                            strokeLinecap="round"
                            style={{
                              '--rain-op': drop.opacity,
                              '--rain-dy': `${drop.fallDy}px`,
                              '--rain-dur': `${drop.durSec}s`,
                              '--rain-delay': `${drop.delaySec}s`,
                            }}
                          />
                        ))}
                        {motionLayer.ripples.map((rp) => (
                          <ellipse
                            key={rp.id}
                            className="sky-ambient__ripple-ring"
                            cx={rp.x}
                            cy={rp.y}
                            rx={rp.r}
                            ry={rp.r * 0.4}
                            fill="none"
                            stroke={motionLayer.soft}
                            strokeWidth="0.95"
                            strokeDasharray="3 4"
                            style={{
                              '--ripple-op': rp.opacity,
                              '--ripple-dur': `${rp.durSec}s`,
                              '--ripple-delay': `${rp.delaySec}s`,
                            }}
                          />
                        ))}
                      </>
                    )
                    : motionLayer.kind === 'hearth-embers'
                      ? (
                        <>
                          {motionLayer.wisps.map((wisp) => (
                            <g key={wisp.id} transform={`translate(${wisp.x} ${wisp.y})`} opacity={wisp.opacity}>
                              {wisp.paths.map((info, pIdx) => (
                                <path
                                  key={`hw-${pIdx}`}
                                  className="sky-ambient__steam-wisp"
                                  d={info.d}
                                  pathLength="100"
                                  fill="none"
                                  stroke={info.stroke || motionLayer.soft}
                                  strokeWidth="1.05"
                                  strokeLinecap="round"
                                  style={{
                                    '--steam-dur': `${wisp.durSec}s`,
                                    '--steam-delay': `${wisp.delaySec}s`,
                                  }}
                                />
                              ))}
                            </g>
                          ))}
                          {motionLayer.embers.map((em) => (
                            <circle
                              key={em.id}
                              className="sky-ambient__ember"
                              cx={em.x}
                              cy={em.y}
                              r={em.r}
                              fill={em.isAccent ? motionLayer.accent : motionLayer.soft}
                              style={{
                                '--ember-op': em.opacity,
                                '--ember-dx': `${em.swayDx}px`,
                                '--ember-dy': `${em.riseDy}px`,
                                '--ember-dur': `${em.durSec}s`,
                                '--ember-delay': `${em.delaySec}s`,
                              }}
                            />
                          ))}
                        </>
                      )
                      : motionLayer.kind === 'floating-lanterns'
                        ? motionLayer.lanterns.map((lt) => (
                            <g key={lt.id} transform={`translate(${lt.x} ${lt.y}) rotate(${lt.tiltDeg})`}>
                              <g
                                className="sky-ambient__lantern-float"
                                style={{
                                  '--lantern-op': lt.opacity,
                                  '--lantern-dx': `${lt.swayDx}px`,
                                  '--lantern-dy': `${lt.riseDy}px`,
                                  '--lantern-dur': `${lt.durSec}s`,
                                  '--lantern-delay': `${lt.delaySec}s`,
                                }}
                              >
                                {lt.bodyPaths.map((info, pIdx) => (
                                  <path
                                    key={`lb-${pIdx}`}
                                    d={info.d}
                                    fill="none"
                                    stroke={info.stroke || motionLayer.accent}
                                    strokeWidth={info.strokeWidth || 1}
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  />
                                ))}
                                {lt.tasselPaths.map((info, pIdx) => (
                                  <path
                                    key={`lt-${pIdx}`}
                                    d={info.d}
                                    fill="none"
                                    stroke={info.stroke || motionLayer.soft}
                                    strokeWidth="0.9"
                                    strokeLinecap="round"
                                  />
                                ))}
                                <circle cx="0" cy="0" r="2.2" fill={motionLayer.accent} />
                              </g>
                            </g>
                          ))
                        : motionLayer.kind === 'dandelion-seeds'
                          ? motionLayer.seeds.map((dd) => (
                              <g key={dd.id} transform={`translate(${dd.x} ${dd.y}) rotate(${dd.tiltDeg})`}>
                                <g
                                  className="sky-ambient__dandelion"
                                  style={{
                                    '--dd-op': dd.opacity,
                                    '--dd-dx': `${dd.driftDx}px`,
                                    '--dd-dy': `${dd.driftDy}px`,
                                    '--dd-dur': `${dd.durSec}s`,
                                    '--dd-delay': `${dd.delaySec}s`,
                                  }}
                                >
                                  {dd.paths.map((info, pIdx) => (
                                    <path
                                      key={`ddp-${pIdx}`}
                                      d={info.d}
                                      fill="none"
                                      stroke={info.stroke || motionLayer.soft}
                                      strokeWidth="0.85"
                                      strokeLinecap="round"
                                    />
                                  ))}
                                  <circle cx="0" cy={dd.size * 1.4} r="1.2" fill={motionLayer.accent} />
                                </g>
                              </g>
                            ))
                          : motionLayer.kind === 'tide-ripples'
                            ? (
                              <>
                                {motionLayer.rings.map((ring) => (
                                  <ellipse
                                    key={ring.id}
                                    className="sky-ambient__ripple-ring"
                                    cx={ring.x}
                                    cy={ring.y}
                                    rx={ring.rx}
                                    ry={ring.ry}
                                    fill="none"
                                    stroke={motionLayer.soft}
                                    strokeWidth="1"
                                    strokeDasharray="4 5"
                                    style={{
                                      '--ripple-op': ring.opacity,
                                      '--ripple-dur': `${ring.durSec}s`,
                                      '--ripple-delay': `${ring.delaySec}s`,
                                    }}
                                  />
                                ))}
                                {motionLayer.dashes.map((dash) => (
                                  <line
                                    key={dash.id}
                                    className="sky-ambient__tide-dash"
                                    x1={dash.x}
                                    y1={dash.y}
                                    x2={dash.x + dash.len}
                                    y2={dash.y}
                                    stroke={motionLayer.accent}
                                    strokeWidth="0.95"
                                    strokeDasharray="5 4"
                                    strokeLinecap="round"
                                    style={{
                                      '--td-op': dash.opacity,
                                      '--td-dx': `${dash.dx}px`,
                                      '--td-dur': `${dash.durSec}s`,
                                      '--td-delay': `${dash.delaySec}s`,
                                    }}
                                  />
                                ))}
                              </>
                            )
                            : motionLayer.kind === 'glimmer-motes'
                              ? motionLayer.motes.map((gm) =>
                                  gm.isStar ? (
                                    <path
                                      key={gm.id}
                                      className="sky-ambient__glimmer"
                                      d={`M ${-gm.size} 0 L ${gm.size} 0 M 0 ${-gm.size * 1.15} L 0 ${gm.size * 1.15}`}
                                      transform={`translate(${gm.x} ${gm.y})`}
                                      stroke={gm.isAccent ? motionLayer.accent : motionLayer.soft}
                                      strokeWidth="0.95"
                                      strokeLinecap="round"
                                      style={{
                                        '--gm-op': gm.opacity,
                                        '--gm-dy': `${gm.driftDy}px`,
                                        '--gm-dur': `${gm.durSec}s`,
                                        '--gm-delay': `${gm.delaySec}s`,
                                      }}
                                    />
                                  ) : (
                                    <circle
                                      key={gm.id}
                                      className="sky-ambient__glimmer"
                                      cx={gm.x}
                                      cy={gm.y}
                                      r={gm.size}
                                      fill={gm.isAccent ? motionLayer.accent : motionLayer.soft}
                                      style={{
                                        '--gm-op': gm.opacity,
                                        '--gm-dy': `${gm.driftDy}px`,
                                        '--gm-dur': `${gm.durSec}s`,
                                        '--gm-delay': `${gm.delaySec}s`,
                                      }}
                                    />
                                  ),
                                )
                              : null}
        </g>

        <g ref={midLayerRef} className="sky-ambient__layer sky-ambient__layer--mid">
          {skyLayers.kind === 'pressed-botanicals' && skyLayers.botanicalScene ? (
            <>
              {skyLayers.botanicalScene.botanicals.map((bot) => (
                <g
                  key={bot.instanceId}
                  className="sky-ambient__motif-life"
                  style={{
                    '--motif-base-op': bot.opacity,
                    '--motif-dur': `${bot.lifeDurSec}s`,
                    '--motif-delay': `${bot.initialDelaySec}s`,
                  }}
                  onAnimationEnd={(event) => {
                    if (
                      event.target === event.currentTarget &&
                      event.animationName === 'motif-slot-life'
                    ) {
                      handleMotifSlotComplete(bot.slotIndex);
                    }
                  }}
                >
                <g transform={`translate(${bot.x} ${bot.y}) rotate(${bot.tiltDeg})`}>
                  <g
                    className="sky-ambient__sway"
                    style={{
                      '--sway-deg': `${bot.swayDeg}deg`,
                      '--sway-dur': `${bot.swayDurSec}s`,
                      '--sway-delay': `${bot.swayDelaySec}s`,
                    }}
                  >
                    {bot.stemPaths.map((info, pIdx) => (
                      <path
                        key={`bs-${pIdx}`}
                        d={info.d}
                        fill="none"
                        stroke={info.stroke || colors.threadSoft}
                        strokeWidth={info.strokeWidth || 1.1}
                        strokeLinecap="round"
                      />
                    ))}
                    {bot.leafPaths.map((info, pIdx) => (
                      <path
                        key={`bl-${pIdx}`}
                        d={info.d}
                        fill="none"
                        stroke={info.stroke || colors.threadSoft}
                        strokeWidth={info.strokeWidth || 0.9}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ))}
                    {bot.berryStemPaths.map((info, pIdx) => (
                      <path
                        key={`bbs-${pIdx}`}
                        d={info.d}
                        fill="none"
                        stroke={info.stroke || colors.threadSoft}
                        strokeWidth={info.strokeWidth || 0.9}
                        strokeLinecap="round"
                      />
                    ))}
                    {(bot.berries ?? []).map((berry, bIdx) => (
                      <circle
                        key={`bb-${bIdx}`}
                        cx={berry.x}
                        cy={berry.y}
                        r={berry.r}
                        fill={bot.berryColor}
                      />
                    ))}
                  </g>
                </g>
                </g>
              ))}
              <g
                transform={`translate(${skyLayers.botanicalScene.emblem.cx} ${skyLayers.botanicalScene.emblem.cy})`}
              >
                <g className="sky-ambient__emblem-breathe">
                <g
                  className="sky-ambient__sway"
                  style={{
                    '--sway-deg': `${skyLayers.botanicalScene.emblem.swayDeg}deg`,
                    '--sway-dur': `${skyLayers.botanicalScene.emblem.swayDurSec}s`,
                    '--sway-delay': '-2s',
                  }}
                >
                  {skyLayers.botanicalScene.emblem.paths.map((info, pIdx) => (
                    <path
                      key={`emb-${pIdx}`}
                      d={info.d}
                      fill="none"
                      stroke={info.stroke || skyLayers.botanicalScene.emblem.accentColor}
                      strokeWidth={info.strokeWidth || 0.9}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ))}
                  <circle
                    cx="0"
                    cy="0"
                    r="2.4"
                    fill={skyLayers.botanicalScene.emblem.accentColor}
                  />
                </g>
                </g>
              </g>
            </>
          ) : null}

          {skyLayers.kind === 'cocoa-hearth' && skyLayers.cocoaScene ? (
            <>
              {skyLayers.cocoaScene.motifs.map((motif) => (
                <g
                  key={motif.instanceId}
                  className="sky-ambient__motif-life"
                  style={{
                    '--motif-base-op': motif.opacity,
                    '--motif-dur': `${motif.lifeDurSec}s`,
                    '--motif-delay': `${motif.initialDelaySec}s`,
                  }}
                  onAnimationEnd={(event) => {
                    if (
                      event.target === event.currentTarget &&
                      event.animationName === 'motif-slot-life'
                    ) {
                      handleMotifSlotComplete(motif.slotIndex);
                    }
                  }}
                >
                <g transform={`translate(${motif.x} ${motif.y}) rotate(${motif.tiltDeg})`}>
                  <g
                    className="sky-ambient__sway"
                    style={{
                      '--sway-deg': `${motif.swayDeg}deg`,
                      '--sway-dur': `${motif.swayDurSec}s`,
                      '--sway-delay': `${motif.swayDelaySec}s`,
                    }}
                  >
                    {motif.kind === 'candy-cane' ? (
                      <>
                        {motif.stripePaths.map((info, pIdx) => (
                          <path
                            key={`ccs-${pIdx}`}
                            d={info.d}
                            fill="none"
                            stroke={info.stroke || motif.accentColor}
                            strokeWidth={info.strokeWidth || 2.35}
                            strokeLinecap="round"
                          />
                        ))}
                        {motif.outlinePaths.map((info, pIdx) => (
                          <path
                            key={`cco-${pIdx}`}
                            d={info.d}
                            fill="none"
                            stroke={info.stroke || colors.thread}
                            strokeWidth={info.strokeWidth || 1.2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        ))}
                      </>
                    ) : motif.kind === 'cinnamon-bundle' ? (
                      <>
                        {motif.stickPaths.map((info, pIdx) => (
                          <path
                            key={`cb-${pIdx}`}
                            d={info.d}
                            fill="none"
                            stroke={info.stroke || colors.thread}
                            strokeWidth={info.strokeWidth || 1.1}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        ))}
                        {motif.twinePaths.map((info, pIdx) => (
                          <path
                            key={`ct-${pIdx}`}
                            d={info.d}
                            fill="none"
                            stroke={info.stroke || motif.accentColor}
                            strokeWidth={info.strokeWidth || 1.2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        ))}
                      </>
                    ) : motif.kind === 'peppermint-sweet' ? (
                      <>
                        {motif.wrapperPaths.map((info, pIdx) => (
                          <path
                            key={`pw-${pIdx}`}
                            d={info.d}
                            fill="none"
                            stroke={info.stroke || colors.threadSoft}
                            strokeWidth={info.strokeWidth || 1.0}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        ))}
                        {motif.swirlPaths.map((info, pIdx) => (
                          <path
                            key={`ps-${pIdx}`}
                            d={info.d}
                            fill="none"
                            stroke={info.stroke || motif.accentColor}
                            strokeWidth={info.strokeWidth || 1.55}
                            strokeLinecap="round"
                          />
                        ))}
                        {motif.circlePaths.map((info, pIdx) => (
                          <path
                            key={`pc-${pIdx}`}
                            d={info.d}
                            fill="none"
                            stroke={info.stroke || colors.thread}
                            strokeWidth={info.strokeWidth || 1.15}
                            strokeLinecap="round"
                          />
                        ))}
                      </>
                    ) : (
                      motif.starPaths.map((info, pIdx) => (
                        <path
                          key={`cs-${pIdx}`}
                          d={info.d}
                          fill="none"
                          stroke={info.stroke || colors.thread}
                          strokeWidth={info.strokeWidth || 1.05}
                          strokeLinecap="round"
                        />
                      ))
                    )}
                  </g>
                </g>
                </g>
              ))}

              <g
                transform={`translate(${skyLayers.cocoaScene.mug.cx} ${skyLayers.cocoaScene.mug.cy})`}
                opacity="0.72"
              >
                {skyLayers.cocoaScene.mug.handlePaths.map((info, pIdx) => (
                  <path
                    key={`mh-${pIdx}`}
                    d={info.d}
                    fill="none"
                    stroke={info.stroke || colors.thread}
                    strokeWidth={info.strokeWidth || 1.5}
                    strokeLinecap="round"
                  />
                ))}
                <polygon
                  points={skyLayers.cocoaScene.mug.bodyBasePoints}
                  fill={colors.clothLight}
                />
                {skyLayers.cocoaScene.mug.bodyPaths.map((info, pIdx) => (
                  <path
                    key={`mb-${pIdx}`}
                    d={info.d}
                    fill="none"
                    stroke={info.stroke || colors.thread}
                    strokeWidth={info.strokeWidth || 1.25}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
                {skyLayers.cocoaScene.mug.frontMarkPaths.map((info, pIdx) => (
                  <path
                    key={`mf-${pIdx}`}
                    d={info.d}
                    fill="none"
                    stroke={info.stroke || colors.threadGold}
                    strokeWidth={info.strokeWidth || 1.05}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
                {skyLayers.cocoaScene.mug.cocoaPaths.map((info, pIdx) => (
                  <path
                    key={`mc-${pIdx}`}
                    d={info.d}
                    fill={info.fill || colors.thread}
                    stroke="none"
                  />
                ))}
                {skyLayers.cocoaScene.mug.marshmallows.map((mm, mIdx) => (
                  <g
                    key={`mm-${mIdx}`}
                    className="sky-ambient__marshmallow-bob"
                    style={{ '--mm-delay': `${-mIdx * 1.4}s` }}
                  >
                    <rect
                      x={mm.x}
                      y={mm.y}
                      width={mm.w}
                      height={mm.h}
                      rx="1"
                      transform={`rotate(${mm.tilt} ${mm.x + mm.w / 2} ${mm.y + mm.h / 2})`}
                      fill={colors.cloth}
                      stroke={colors.threadSoft}
                      strokeWidth="0.7"
                    />
                  </g>
                ))}
                {skyLayers.cocoaScene.mug.rimPaths.map((info, pIdx) => (
                  <path
                    key={`mr-${pIdx}`}
                    d={info.d}
                    fill="none"
                    stroke={info.stroke || colors.thread}
                    strokeWidth={info.strokeWidth || 1.25}
                    strokeLinecap="round"
                  />
                ))}
                {skyLayers.cocoaScene.mug.wisps.map((wisp) =>
                  wisp.paths.map((info, pIdx) => (
                    <path
                      key={`${wisp.id}-${pIdx}`}
                      className="sky-ambient__steam-wisp"
                      d={info.d}
                      pathLength="100"
                      fill="none"
                      stroke={info.stroke || colors.threadSoft}
                      strokeWidth={info.strokeWidth || 1.15}
                      strokeLinecap="round"
                      style={{
                        '--steam-dur': `${wisp.durSec}s`,
                        '--steam-delay': `${wisp.delaySec}s`,
                      }}
                    />
                  )),
                )}
              </g>
            </>
          ) : null}

          {skyLayers.themedScene ? (
            <>
              {skyLayers.themedScene.motifs.map((motif) => (
                <g
                  key={motif.instanceId}
                  className="sky-ambient__motif-life"
                  style={{
                    '--motif-base-op': motif.opacity,
                    '--motif-dur': `${motif.lifeDurSec}s`,
                    '--motif-delay': `${motif.initialDelaySec}s`,
                  }}
                  onAnimationEnd={(event) => {
                    if (
                      event.target === event.currentTarget &&
                      event.animationName === 'motif-slot-life'
                    ) {
                      handleMotifSlotComplete(motif.slotIndex);
                    }
                  }}
                >
                  <g transform={`translate(${motif.x} ${motif.y}) rotate(${motif.tiltDeg})`}>
                    <g
                      className="sky-ambient__sway"
                      style={{
                        '--sway-deg': `${motif.swayDeg}deg`,
                        '--sway-dur': `${motif.swayDurSec}s`,
                        '--sway-delay': `${motif.swayDelaySec}s`,
                      }}
                    >
                      {motif.paths.map((info, pIdx) => (
                        <path
                          key={`thp-${pIdx}`}
                          d={info.d}
                          fill={info.fill}
                          stroke={info.stroke}
                          strokeWidth={info.strokeWidth}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      ))}
                      {motif.dots.map((dot, dIdx) => (
                        <circle
                          key={`thd-${dIdx}`}
                          cx={dot.cx}
                          cy={dot.cy}
                          r={dot.r}
                          fill={dot.fill}
                        />
                      ))}
                    </g>
                  </g>
                </g>
              ))}

              <g
                transform={`translate(${skyLayers.themedScene.emblem.cx} ${skyLayers.themedScene.emblem.cy})`}
              >
                <g className="sky-ambient__emblem-breathe">
                  <g
                    className="sky-ambient__sway"
                    style={{
                      '--sway-deg': `${skyLayers.themedScene.emblem.swayDeg}deg`,
                      '--sway-dur': `${skyLayers.themedScene.emblem.swayDurSec}s`,
                      '--sway-delay': '-2s',
                    }}
                  >
                    {skyLayers.themedScene.emblem.paths.map((info, pIdx) => (
                      <path
                        key={`thep-${pIdx}`}
                        d={info.d}
                        fill={info.fill}
                        stroke={info.stroke}
                        strokeWidth={info.strokeWidth}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ))}
                    {skyLayers.themedScene.emblem.dots.map((dot, dIdx) => (
                      <circle
                        key={`thed-${dIdx}`}
                        cx={dot.cx}
                        cy={dot.cy}
                        r={dot.r}
                        fill={dot.fill}
                      />
                    ))}
                    {(skyLayers.themedScene.emblem.wisps ?? []).map((wisp) =>
                      wisp.paths.map((info, pIdx) => (
                        <path
                          key={`${wisp.id}-${pIdx}`}
                          className="sky-ambient__steam-wisp"
                          d={info.d}
                          pathLength="100"
                          fill="none"
                          stroke={info.stroke}
                          strokeWidth={info.strokeWidth}
                          strokeLinecap="round"
                          style={{
                            '--steam-dur': `${wisp.durSec}s`,
                            '--steam-delay': `${wisp.delaySec}s`,
                          }}
                        />
                      )),
                    )}
                  </g>
                </g>
              </g>
            </>
          ) : null}

          {skyLayers.kind === 'custom-canvas' && skyLayers.customScene ? (
            <>
              <g opacity="0.72">
                {skyLayers.customScene.strokes.map((stroke) => (
                  <g key={stroke.id}>
                    {stroke.dot ? (
                      <circle
                        cx={stroke.dot.cx}
                        cy={stroke.dot.cy}
                        r={stroke.dot.r}
                        fill={stroke.color}
                      />
                    ) : null}
                    {stroke.paths.map((info, pIdx) => (
                      <path
                        key={`ust-${pIdx}`}
                        d={info.d}
                        fill="none"
                        stroke={info.stroke}
                        strokeWidth={info.strokeWidth}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ))}
                  </g>
                ))}
              </g>
              {skyLayers.customScene.stickers.map((sticker) => (
                <g
                  key={sticker.id}
                  transform={`translate(${sticker.x} ${sticker.y}) rotate(${sticker.tiltDeg})`}
                  opacity="0.82"
                >
                  <g
                    className="sky-ambient__sway"
                    style={{
                      '--sway-deg': `${sticker.swayDeg}deg`,
                      '--sway-dur': `${sticker.swayDurSec}s`,
                      '--sway-delay': `${sticker.swayDelaySec}s`,
                    }}
                  >
                    {sticker.built.paths.map((info, pIdx) => (
                      <path
                        key={`usk-p-${pIdx}`}
                        d={info.d}
                        fill={info.fill}
                        stroke={info.stroke}
                        strokeWidth={info.strokeWidth}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ))}
                    {sticker.built.dots.map((dot, dIdx) => (
                      <circle
                        key={`usk-d-${dIdx}`}
                        cx={dot.cx}
                        cy={dot.cy}
                        r={dot.r}
                        fill={dot.fill}
                      />
                    ))}
                  </g>
                </g>
              ))}
            </>
          ) : null}

          {(skyLayers.midStars.length > 0
            ? skyLayers.midStars
            : motionLayer.kind === 'shooting-stars'
              ? motionLayer.starfield.mid
              : []
          ).map((cross) => {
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

          {shootingStar && activeMotion === 'shooting-stars' ? (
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

          {periodicEvent && periodicEvent.kind === 'petal' ? (
            <g
              key={periodicEvent.id}
              className="sky-ambient__petal"
              style={{
                '--petal-sx': `${periodicEvent.startX}px`,
                '--petal-sy': `${periodicEvent.startY}px`,
                '--petal-ex': `${periodicEvent.endX}px`,
                '--petal-ey': `${periodicEvent.endY}px`,
                '--petal-dur': `${periodicEvent.durationMs}ms`,
              }}
            >
              {periodicEvent.paths.map((info, pIdx) => (
                <path
                  key={`pp-${pIdx}`}
                  d={info.d}
                  fill="none"
                  stroke={info.stroke || periodicEvent.strokeColor}
                  strokeWidth={info.strokeWidth || 0.9}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
            </g>
          ) : null}

          {periodicEvent && periodicEvent.kind === 'dandelion' ? (
            <g
              key={periodicEvent.id}
              className="sky-ambient__dandelion-hero"
              style={{
                '--petal-sx': `${periodicEvent.startX}px`,
                '--petal-sy': `${periodicEvent.startY}px`,
                '--petal-ex': `${periodicEvent.endX}px`,
                '--petal-ey': `${periodicEvent.endY}px`,
                '--petal-dur': `${periodicEvent.durationMs}ms`,
              }}
            >
              {periodicEvent.paths.map((info, pIdx) => (
                <path
                  key={`pd-${pIdx}`}
                  d={info.d}
                  fill="none"
                  stroke={info.stroke || periodicEvent.strokeColor}
                  strokeWidth={info.strokeWidth || 0.85}
                  strokeLinecap="round"
                />
              ))}
              <circle cx="0" cy={periodicEvent.size * 1.4} r="1.4" fill={motionLayer.accent} />
            </g>
          ) : null}

          {periodicEvent && periodicEvent.kind === 'ember-arc' ? (
            <circle
              key={periodicEvent.id}
              className="sky-ambient__ember-arc"
              cx="0"
              cy="0"
              r="2.4"
              fill={periodicEvent.color}
              style={{
                '--arc-sx': `${periodicEvent.startX}px`,
                '--arc-sy': `${periodicEvent.startY}px`,
                '--arc-ex': `${periodicEvent.endX}px`,
                '--arc-ey': `${periodicEvent.endY}px`,
                '--ember-arc-dur': `${periodicEvent.durationMs}ms`,
              }}
            />
          ) : null}
        </g>
      </svg>
    </div>
  );
}
