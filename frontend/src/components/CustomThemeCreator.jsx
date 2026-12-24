import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import rough from 'roughjs';
import { ensureVisibleInkColor } from '../lib/colorContrast.js';
import {
  BACKGROUND_ANIMATION_OPTIONS,
  buildMotionScene,
  getDefaultMotionForAmbientKind,
} from '../lib/skyAnimations.js';
import {
  buildConstellationInstance,
  buildMoonLitPolygon,
  buildStarfield,
  CONSTELLATION_TEMPLATES,
  getConstellationZones,
  getMoonPhase,
  seededUnit,
} from '../lib/skyCraft.js';
import {
  buildThemedDecorationScene,
  EXTENDED_DECORATION_KINDS,
} from '../lib/skyDecorations.js';
import {
  buildBotanicalScene,
  buildCocoaHearthScene,
} from '../lib/skyMotifs.js';
import { getStarSeed } from '../lib/starField.js';
import {
  buildStickerRoughPaths,
  resolveScrapbookColor,
} from '../lib/stickers.js';
import { uiSounds } from '../lib/uiSounds.js';
import {
  buildCustomThemeObject,
  CUSTOM_AMBIENT_OPTIONS,
  DEFAULT_CUSTOM_THEME_INPUT,
  generateRandomThemeInput,
  getContrastRatio,
  prepareThemeBackgroundImage,
} from '../themes/customThemeBuilder.js';
import { useTheme } from '../themes/useTheme.js';
import { RoughPatch } from './RoughPatch.jsx';
import { ScrapbookDrawPad } from './ScrapbookDrawPad.jsx';
import { ScrapbookOptionCarousel } from './ScrapbookOptionCarousel.jsx';
import './SkyAmbient.css';
import './CustomThemeCreator.css';

const PREVIEW_W = 360;
const PREVIEW_H = 540;
const PREVIEW_SEED = 42;
const PREVIEW_MOTIF_SLOTS = Array.from({ length: 6 }, (_, i) => ({
  templateIdx: i,
  generation: 0,
}));
const PREVIEW_SAMPLE_STARS = [
  { x: 26, y: 40, size: 22, filled: true, gold: false, seed: 11 },
  { x: 64, y: 36, size: 19, filled: true, gold: true, seed: 23 },
  { x: 48, y: 55, size: 25, filled: false, gold: true, seed: 37 },
  { x: 76, y: 63, size: 18, filled: true, gold: false, seed: 51 },
];

function buildMiniStarPolygon(cx, cy, outerR, seed) {
  const pts = [];
  const innerR = outerR * 0.44;
  for (let i = 0; i < 10; i += 1) {
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const jitter = 0.88 + seededUnit(seed, i) * 0.24;
    const r = (i % 2 === 0 ? outerR : innerR) * jitter;
    pts.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
  }
  return pts;
}

function LiveThemeSkyPreview({
  theme,
  decorationMode,
  ambientKind,
  ambientMotion,
  customStrokes,
  customStickers,
}) {
  const colors = theme.colors;
  const cloth = colors.cloth;
  const clothShadow = colors.clothShadow;
  const clothLight = colors.clothLight;
  const thread = colors.thread;
  const threadSoft = colors.threadSoft;
  const threadGold = colors.threadGold;
  const ambient = theme.animation?.ambient;
  const bgImage = theme.background?.image;
  const scrim = theme.background?.scrim;
  const actionFill = theme.craft?.patch?.actionFill ?? threadGold;
  const actionText = theme.craft?.patch?.actionText ?? cloth;

  const decoration = useMemo(() => {
    const generator = rough.generator();
    const safeColors = { cloth, clothShadow, clothLight, thread, threadSoft, threadGold };
    const accent = ensureVisibleInkColor(threadGold, cloth, 3.2);
    const soft = ensureVisibleInkColor(threadSoft, cloth, 2.8);
    const primary = ensureVisibleInkColor(thread, cloth, 3.2);

    if (decorationMode === 'custom') {
      const strokeItems = (customStrokes ?? []).map((stroke) => {
        const strokeColor = resolveScrapbookColor(stroke.color, safeColors, {
          backgroundHex: cloth,
          minContrast: 3.4,
        });
        const pts = stroke.points.map(([x, y]) => [
          (x / 100) * PREVIEW_W,
          (y / 100) * PREVIEW_H,
        ]);
        const sw = Math.max(1.2, stroke.width * 1.1);
        if (pts.length === 1) {
          return {
            id: stroke.id,
            color: strokeColor,
            dot: { cx: pts[0][0], cy: pts[0][1], r: Math.max(1.6, sw * 0.72) },
            paths: [],
          };
        }
        const drawable = generator.curve(pts, {
          seed: getStarSeed(stroke.id),
          roughness: 1.0,
          bowing: 0.7,
          stroke: strokeColor,
          strokeWidth: sw,
          disableMultiStroke: true,
        });
        return {
          id: stroke.id,
          color: strokeColor,
          dot: null,
          paths: generator.toPaths(drawable).map((info) => ({
            d: info.d,
            stroke: info.stroke || strokeColor,
            strokeWidth: info.strokeWidth || sw,
          })),
        };
      });

      const stickerItems = (customStickers ?? []).map((sticker) => ({
        id: sticker.id,
        px: (sticker.x / 100) * PREVIEW_W,
        py: (sticker.y / 100) * PREVIEW_H,
        tiltDeg: sticker.tiltDeg,
        built: buildStickerRoughPaths(generator, sticker.kind, {
          size: 30 * sticker.scale,
          color: resolveScrapbookColor(sticker.color, safeColors, {
            backgroundHex: cloth,
            minContrast: 3.4,
          }),
          accentColor: accent,
          seed: getStarSeed(sticker.id),
        }),
      }));

      return { kind: 'custom-canvas', strokeItems, stickerItems };
    }

    if (!ambientKind || ambientKind === 'none') {
      return { kind: 'none' };
    }

    if (ambientKind === 'stitched-night-sky') {
      const starfield = buildStarfield(PREVIEW_W, PREVIEW_H, PREVIEW_SEED, 24);
      const zones = getConstellationZones(PREVIEW_W, PREVIEW_H).slice(0, 2);
      const constellations = zones.map((zone, idx) => {
        const inst = buildConstellationInstance({
          template: CONSTELLATION_TEMPLATES[idx % CONSTELLATION_TEMPLATES.length],
          zone,
          seed: PREVIEW_SEED + idx * 131,
          scaleMultiplier: 0.85,
          minOp: 0.34,
          maxOp: 0.56,
          cycleSec: 30,
          initialDelaySec: 0,
          instanceId: `pv-c-${idx}`,
        });
        const edgePaths = inst.edges.flatMap((edge, eIdx) =>
          generator.toPaths(
            generator.line(edge.from.x, edge.from.y, edge.to.x, edge.to.y, {
              seed: PREVIEW_SEED + idx * 17 + eIdx * 7,
              roughness: 1.3,
              stroke: soft,
              strokeWidth: 1.0,
              disableMultiStroke: true,
            }),
          ),
        );
        return { ...inst, edgePaths };
      });
      const moonPhase = getMoonPhase(new Date(2026, 11, 13, 21, 0, 0));
      const moonX = PREVIEW_W - 48;
      const moonY = 92;
      const litPts = buildMoonLitPolygon(moonX, moonY, 15, moonPhase.phase, 14);
      const moonPaths = litPts
        ? generator.toPaths(
            generator.polygon(litPts, {
              seed: PREVIEW_SEED + 85,
              roughness: 1.1,
              stroke: accent,
              strokeWidth: 1.0,
              fill: accent,
              fillStyle: 'hachure',
              hachureGap: 4,
              disableMultiStroke: true,
            }),
          )
        : [];
      return {
        kind: 'stitched-night-sky',
        farStars: starfield.far,
        midStars: starfield.mid,
        constellations,
        moonPaths,
        accent,
        soft,
        primary,
      };
    }

    if (ambientKind === 'pressed-botanicals') {
      const scene = buildBotanicalScene(
        PREVIEW_W,
        PREVIEW_H,
        PREVIEW_SEED,
        ambient ?? {},
        PREVIEW_MOTIF_SLOTS,
      );
      const botanicals = scene.botanicals.map((bot) => {
        const stemColor = bot.isHero ? primary : soft;
        return {
          ...bot,
          stemPaths: generator.toPaths(
            generator.curve(bot.stemPts, {
              seed: bot.seed,
              roughness: 1.2,
              bowing: 0.85,
              stroke: stemColor,
              strokeWidth: bot.isHero ? 1.25 : 1.0,
              disableMultiStroke: true,
            }),
          ),
          leafPaths: bot.leaves.flatMap((leaf, lIdx) =>
            generator.toPaths(
              generator.polygon(leaf.pts, {
                seed: bot.seed + 13 + lIdx * 7,
                roughness: 1.1,
                stroke: stemColor,
                strokeWidth: 0.95,
                fill: leaf.filled ? (bot.isHero ? accent : soft) : 'none',
                fillStyle: 'hachure',
                hachureGap: 3.8,
                disableMultiStroke: true,
              }),
            ),
          ),
          berryColor: accent,
        };
      });
      const emblemPaths = scene.emblem.petals.flatMap((petal, pIdx) =>
        generator.toPaths(
          generator.polygon(petal.pts, {
            seed: PREVIEW_SEED + 311 + pIdx * 11,
            roughness: 1.1,
            stroke: accent,
            strokeWidth: 0.95,
            fill: pIdx % 2 === 0 ? accent : 'none',
            fillStyle: 'hachure',
            hachureGap: 4,
            disableMultiStroke: true,
          }),
        ),
      );
      return { kind: 'pressed-botanicals', botanicals, emblem: { ...scene.emblem, paths: emblemPaths, accent } };
    }

    if (ambientKind === 'cocoa-hearth') {
      const scene = buildCocoaHearthScene(
        PREVIEW_W,
        PREVIEW_H,
        PREVIEW_SEED,
        ambient ?? {},
        PREVIEW_MOTIF_SLOTS,
      );
      const motifs = scene.motifs.map((motif) => {
        if (motif.kind === 'candy-cane') {
          return {
            ...motif,
            paths: [
              ...generator.toPaths(generator.curve(motif.geometry.leftRail, { seed: motif.seed, roughness: 1.1, stroke: primary, strokeWidth: 1.2, disableMultiStroke: true })),
              ...generator.toPaths(generator.curve(motif.geometry.rightRail, { seed: motif.seed + 5, roughness: 1.1, stroke: primary, strokeWidth: 1.2, disableMultiStroke: true })),
              ...motif.geometry.stripes.flatMap((seg, sIdx) =>
                generator.toPaths(generator.line(seg.x1, seg.y1, seg.x2, seg.y2, { seed: motif.seed + 23 + sIdx * 3, roughness: 0.9, stroke: accent, strokeWidth: 2.2, disableMultiStroke: true })),
              ),
            ],
          };
        }
        if (motif.kind === 'cinnamon-bundle') {
          return {
            ...motif,
            paths: [
              ...motif.geometry.sticks.flatMap((poly, sIdx) =>
                generator.toPaths(generator.polygon(poly, { seed: motif.seed + sIdx * 9, roughness: 1.1, stroke: primary, strokeWidth: 1.05, fill: soft, fillStyle: 'hachure', hachureGap: 3.6, disableMultiStroke: true })),
              ),
              ...generator.toPaths(generator.line(motif.geometry.twineLoop[0][0], motif.geometry.twineLoop[0][1], motif.geometry.twineLoop[1][0], motif.geometry.twineLoop[1][1], { seed: motif.seed + 25, stroke: accent, strokeWidth: 1.4, disableMultiStroke: true })),
            ],
          };
        }
        if (motif.kind === 'peppermint-sweet') {
          return {
            ...motif,
            paths: [
              ...generator.toPaths(generator.circle(0, 0, motif.geometry.radius * 2, { seed: motif.seed + 3, stroke: primary, strokeWidth: 1.15, disableMultiStroke: true })),
              ...motif.geometry.spokes.flatMap((pts, sIdx) =>
                generator.toPaths(generator.curve(pts, { seed: motif.seed + 11 + sIdx * 3, stroke: accent, strokeWidth: 1.5, disableMultiStroke: true })),
              ),
            ],
          };
        }
        return {
          ...motif,
          paths: motif.geometry.segments.flatMap((seg, sIdx) =>
            generator.toPaths(generator.line(seg.x1, seg.y1, seg.x2, seg.y2, { seed: motif.seed + sIdx * 5, stroke: seg.main ? primary : soft, strokeWidth: seg.main ? 1.15 : 0.9, disableMultiStroke: true })),
          ),
        };
      });
      const mugBody = generator.toPaths(
        generator.polygon(scene.mug.bodyPts, {
          seed: PREVIEW_SEED + 401,
          roughness: 1.1,
          stroke: primary,
          strokeWidth: 1.3,
          fill: clothLight,
          fillStyle: 'hachure',
          hachureGap: 4,
          disableMultiStroke: true,
        }),
      );
      const mugHandle = generator.toPaths(
        generator.curve(scene.mug.handlePts, {
          seed: PREVIEW_SEED + 405,
          roughness: 1.05,
          stroke: primary,
          strokeWidth: 1.4,
          disableMultiStroke: true,
        }),
      );
      const mugRim = generator.toPaths(
        generator.ellipse(scene.mug.rimCenter[0], scene.mug.rimCenter[1], scene.mug.rimRx * 2, scene.mug.rimRy * 2, {
          seed: PREVIEW_SEED + 409,
          stroke: primary,
          strokeWidth: 1.2,
          disableMultiStroke: true,
        }),
      );
      const mugWisps = scene.mug.wisps.map((wisp, wIdx) => ({
        ...wisp,
        id: `pv-st-${wIdx}`,
        paths: generator.toPaths(
          generator.curve(wisp.pts, { seed: PREVIEW_SEED + 421 + wIdx * 13, stroke: soft, strokeWidth: 1.1, disableMultiStroke: true }),
        ),
      }));
      return {
        kind: 'cocoa-hearth',
        motifs,
        mug: {
          cx: scene.mug.cx,
          cy: scene.mug.cy,
          bodyBasePoints: scene.mug.bodyPts.map(([x, y]) => `${x},${y}`).join(' '),
          mugBody,
          mugHandle,
          mugRim,
          mugWisps,
        },
        clothLight,
      };
    }

    if (EXTENDED_DECORATION_KINDS.has(ambientKind)) {
      const themedScene = buildThemedDecorationScene(
        ambientKind,
        PREVIEW_W,
        PREVIEW_H,
        PREVIEW_SEED,
        ambient ?? {},
        PREVIEW_MOTIF_SLOTS,
        generator,
        safeColors,
      );
      return { kind: 'themed', themedScene };
    }

    return { kind: 'none' };
  }, [
    ambient,
    ambientKind,
    cloth,
    clothLight,
    clothShadow,
    customStickers,
    customStrokes,
    decorationMode,
    thread,
    threadGold,
    threadSoft,
  ]);

  const motionLayer = useMemo(() => {
    const raw = buildMotionScene(ambientMotion, PREVIEW_W, PREVIEW_H, PREVIEW_SEED);
    const generator = rough.generator();
    const accent = ensureVisibleInkColor(threadGold, cloth, 3.2);
    const soft = ensureVisibleInkColor(threadSoft, cloth, 2.8);

    if (raw.kind === 'floating-lanterns') {
      const lanterns = raw.lanterns.slice(0, 5).map((lt) => {
        const hw = lt.w / 2;
        const hh = lt.h / 2;
        const bodyPaths = generator.toPaths(
          generator.polygon(
            [[-hw * 0.72, -hh], [hw * 0.72, -hh], [hw, -hh * 0.3], [hw, hh * 0.35], [hw * 0.68, hh], [-hw * 0.68, hh], [-hw, hh * 0.35], [-hw, -hh * 0.3]],
            { seed: lt.seed, roughness: 1.05, stroke: accent, strokeWidth: 1.1, fill: accent, fillStyle: 'hachure', hachureGap: 4, disableMultiStroke: true },
          ),
        );
        return { ...lt, bodyPaths };
      });
      return { ...raw, lanterns, accent, soft };
    }

    if (raw.kind === 'dandelion-seeds') {
      const seeds = raw.seeds.slice(0, 8).map((dd) => {
        const paths = [];
        for (let i = 0; i < 6; i += 1) {
          const a = -Math.PI * 0.9 + (i / 5) * Math.PI * 0.8;
          paths.push(...generator.toPaths(generator.line(0, 0, Math.cos(a) * dd.size, Math.sin(a) * dd.size, { seed: dd.seed + i * 3, stroke: soft, strokeWidth: 0.85, disableMultiStroke: true })));
        }
        paths.push(...generator.toPaths(generator.line(0, 0, 0, dd.size * 1.35, { seed: dd.seed + 25, stroke: soft, strokeWidth: 0.85, disableMultiStroke: true })));
        return { ...dd, paths };
      });
      return { ...raw, seeds, accent, soft };
    }

    if (raw.kind === 'hearth-embers') {
      return { ...raw, embers: raw.embers.slice(0, 14), wisps: [], accent, soft };
    }

    return { ...raw, accent, soft };
  }, [ambientMotion, cloth, threadGold, threadSoft]);

  const sampleStars = useMemo(() => {
    const generator = rough.generator();
    const safeThread = ensureVisibleInkColor(thread, cloth, 3.2);
    const safeGold = ensureVisibleInkColor(threadGold, cloth, 3.4);
    const underlinePaths = generator.toPaths(
      generator.line(2, 6, 132, 4, {
        seed: 73,
        roughness: 1.6,
        stroke: safeGold,
        strokeWidth: 1.6,
        disableMultiStroke: true,
      }),
    );
    const stars = PREVIEW_SAMPLE_STARS.map((st) => {
      const stroke = st.gold ? safeGold : safeThread;
      const poly = buildMiniStarPolygon(0, 0, st.size * 0.5, st.seed);
      const paths = generator.toPaths(
        generator.polygon(poly, {
          seed: st.seed,
          roughness: 1.5,
          bowing: 1.2,
          stroke,
          strokeWidth: st.filled ? 1.35 : 1.6,
          fill: st.filled ? stroke : 'none',
          fillStyle: 'hachure',
          hachureGap: 3.4,
          fillWeight: 0.8,
          disableMultiStroke: true,
        }),
      );
      return { ...st, stroke, paths };
    });
    return { underlinePaths, stars, safeGold };
  }, [cloth, thread, threadGold]);

  return (
    <div
      className="custom-theme-preview"
      style={{
        backgroundColor: cloth,
        boxShadow: `inset 0 0 32px ${clothShadow}`,
      }}
      aria-label="Live theme preview"
    >
      {bgImage ? (
        <div
          className="custom-theme-preview__img"
          style={{ backgroundImage: `url("${bgImage}")` }}
          aria-hidden="true"
        />
      ) : null}
      {scrim ? (
        <div
          className="custom-theme-preview__scrim"
          style={{ backgroundColor: scrim }}
          aria-hidden="true"
        />
      ) : null}

      {/* Decoration layer matching live cloth aspect */}
      <svg
        className="custom-theme-preview__svg"
        viewBox={`0 0 ${PREVIEW_W} ${PREVIEW_H}`}
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
        focusable="false"
      >
        {decoration.kind === 'custom-canvas' ? (
          <>
            <g opacity="0.82">
              {decoration.strokeItems.map((item) => (
                <g key={item.id}>
                  {item.dot ? (
                    <circle cx={item.dot.cx} cy={item.dot.cy} r={item.dot.r} fill={item.color} />
                  ) : null}
                  {item.paths.map((info, i) => (
                    <path
                      key={i}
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
            {decoration.stickerItems.map((sticker) => (
              <g
                key={sticker.id}
                transform={`translate(${sticker.px} ${sticker.py}) rotate(${sticker.tiltDeg})`}
                opacity="0.88"
              >
                {sticker.built.paths.map((info, i) => (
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
                {sticker.built.dots.map((dot, i) => (
                  <circle key={`d-${i}`} cx={dot.cx} cy={dot.cy} r={dot.r} fill={dot.fill} />
                ))}
              </g>
            ))}
          </>
        ) : decoration.kind === 'stitched-night-sky' ? (
          <>
            {decoration.farStars.map((dot) => (
              <circle
                key={dot.id}
                cx={dot.x}
                cy={dot.y}
                r={dot.r}
                fill={decoration.soft}
                opacity="0.45"
              />
            ))}
            {decoration.constellations.map((group) => (
              <g key={group.instanceId} opacity="0.48">
                {group.edgePaths.map((info, i) => (
                  <path
                    key={i}
                    d={info.d}
                    fill="none"
                    stroke={info.stroke || decoration.soft}
                    strokeWidth="1"
                    strokeDasharray="3 5"
                    strokeLinecap="round"
                  />
                ))}
                {group.nodes.map((node, nIdx) => (
                  <circle
                    key={nIdx}
                    cx={node.x}
                    cy={node.y}
                    r={node.weight === 'anchor' ? 2.1 : 1.4}
                    fill={node.weight === 'anchor' ? decoration.accent : decoration.primary}
                  />
                ))}
              </g>
            ))}
            <g opacity="0.58">
              {decoration.moonPaths.map((info, i) => (
                <path
                  key={i}
                  d={info.d}
                  fill="none"
                  stroke={info.stroke || decoration.accent}
                  strokeWidth="1.05"
                  strokeLinecap="round"
                />
              ))}
            </g>
          </>
        ) : decoration.kind === 'pressed-botanicals' ? (
          <>
            {decoration.botanicals.map((bot) => (
              <g key={bot.instanceId} transform={`translate(${bot.x} ${bot.y}) rotate(${bot.tiltDeg})`} opacity="0.58">
                {bot.stemPaths.map((info, i) => (
                  <path key={`bs-${i}`} d={info.d} fill="none" stroke={info.stroke} strokeWidth={info.strokeWidth} strokeLinecap="round" />
                ))}
                {bot.leafPaths.map((info, i) => (
                  <path key={`bl-${i}`} d={info.d} fill="none" stroke={info.stroke} strokeWidth={info.strokeWidth} strokeLinecap="round" />
                ))}
                {(bot.berries ?? []).map((berry, bIdx) => (
                  <circle key={`bb-${bIdx}`} cx={berry.x} cy={berry.y} r={berry.r} fill={bot.berryColor} />
                ))}
              </g>
            ))}
            <g transform={`translate(${decoration.emblem.cx} ${decoration.emblem.cy})`} opacity="0.62">
              {decoration.emblem.paths.map((info, i) => (
                <path key={i} d={info.d} fill="none" stroke={info.stroke} strokeWidth={info.strokeWidth} strokeLinecap="round" />
              ))}
              <circle cx="0" cy="0" r="2.2" fill={decoration.emblem.accent} />
            </g>
          </>
        ) : decoration.kind === 'cocoa-hearth' ? (
          <>
            {decoration.motifs.map((motif) => (
              <g key={motif.instanceId} transform={`translate(${motif.x} ${motif.y}) rotate(${motif.tiltDeg})`} opacity="0.62">
                {motif.paths.map((info, i) => (
                  <path key={i} d={info.d} fill="none" stroke={info.stroke} strokeWidth={info.strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
                ))}
              </g>
            ))}
            <g transform={`translate(${decoration.mug.cx} ${decoration.mug.cy})`} opacity="0.72">
              {decoration.mug.mugHandle.map((info, i) => (
                <path key={`mh-${i}`} d={info.d} fill="none" stroke={info.stroke} strokeWidth={info.strokeWidth} strokeLinecap="round" />
              ))}
              <polygon points={decoration.mug.bodyBasePoints} fill={decoration.clothLight} />
              {decoration.mug.mugBody.map((info, i) => (
                <path key={`mb-${i}`} d={info.d} fill="none" stroke={info.stroke} strokeWidth={info.strokeWidth} strokeLinecap="round" />
              ))}
              {decoration.mug.mugRim.map((info, i) => (
                <path key={`mr-${i}`} d={info.d} fill="none" stroke={info.stroke} strokeWidth={info.strokeWidth} strokeLinecap="round" />
              ))}
              {decoration.mug.mugWisps.map((wisp) =>
                wisp.paths.map((info, i) => (
                  <path
                    key={`${wisp.id}-${i}`}
                    className="sky-ambient__steam-wisp"
                    d={info.d}
                    pathLength="100"
                    fill="none"
                    stroke={info.stroke}
                    strokeWidth="1.05"
                    strokeLinecap="round"
                    style={{ '--steam-dur': `${wisp.durSec}s`, '--steam-delay': `${wisp.delaySec}s` }}
                  />
                )),
              )}
            </g>
          </>
        ) : decoration.kind === 'themed' && decoration.themedScene ? (
          <>
            {decoration.themedScene.motifs.map((motif) => (
              <g key={motif.instanceId} transform={`translate(${motif.x} ${motif.y}) rotate(${motif.tiltDeg})`} opacity="0.62">
                {motif.paths.map((info, i) => (
                  <path key={`tp-${i}`} d={info.d} fill={info.fill} stroke={info.stroke} strokeWidth={info.strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
                ))}
                {motif.dots.map((dot, dIdx) => (
                  <circle key={`td-${dIdx}`} cx={dot.cx} cy={dot.cy} r={dot.r} fill={dot.fill} />
                ))}
              </g>
            ))}
            <g transform={`translate(${decoration.themedScene.emblem.cx} ${decoration.themedScene.emblem.cy})`} opacity="0.68">
              {decoration.themedScene.emblem.paths.map((info, i) => (
                <path key={`ep-${i}`} d={info.d} fill={info.fill} stroke={info.stroke} strokeWidth={info.strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
              ))}
              {decoration.themedScene.emblem.dots.map((dot, dIdx) => (
                <circle key={`ed-${dIdx}`} cx={dot.cx} cy={dot.cy} r={dot.r} fill={dot.fill} />
              ))}
            </g>
          </>
        ) : null}

        {/* Live background animation layer */}
        {motionLayer.kind === 'shooting-stars' ? (
          <>
            {motionLayer.starfield.far.slice(0, 18).map((dot) => (
              <circle
                key={dot.id}
                className="sky-ambient__twinkle"
                cx={dot.x}
                cy={dot.y}
                r={dot.r * 1.15}
                fill={motionLayer.soft}
                style={{
                  '--twinkle-min': dot.minOpacity,
                  '--twinkle-max': dot.maxOpacity,
                  '--twinkle-dur': `${dot.twinkleDurSec}s`,
                  '--twinkle-delay': `${dot.twinkleDelaySec}s`,
                }}
              />
            ))}
            <path
              className="custom-theme-preview__meteor"
              d="M 48 158 Q 145 128 242 184"
              pathLength="100"
              fill="none"
              stroke={motionLayer.accent}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </>
        ) : motionLayer.kind === 'fireflies' ? (
          motionLayer.fireflies.slice(0, 12).map((ff) => (
            <g
              key={ff.id}
              className="sky-ambient__firefly"
              style={{
                '--ff-min': Math.min(0.28, ff.minOp + 0.1),
                '--ff-max': Math.min(0.95, ff.maxOp + 0.25),
                '--ff-dx': `${ff.dx}px`,
                '--ff-dy': `${ff.dy}px`,
                '--ff-dur': `${ff.durSec}s`,
                '--ff-delay': `${ff.delaySec}s`,
              }}
            >
              <circle cx={ff.x} cy={ff.y} r={ff.r * 3} fill={motionLayer.accent} opacity="0.24" />
              <circle cx={ff.x} cy={ff.y} r={ff.r * 1.35} fill={ff.isAccent ? motionLayer.accent : thread} />
            </g>
          ))
        ) : motionLayer.kind === 'drifting-petals' ? (
          motionLayer.motes.slice(0, 18).map((fleck) => (
            <circle
              key={fleck.id}
              className="sky-ambient__mote"
              cx={fleck.x}
              cy={fleck.y}
              r={fleck.size * 1.25}
              fill={fleck.isGoldMote ? motionLayer.accent : motionLayer.soft}
              style={{
                '--mote-op': Math.min(0.65, fleck.opacity * 1.6),
                '--mote-dx': `${fleck.driftDx}px`,
                '--mote-dur': `${fleck.driftDurSec}s`,
                '--mote-delay': `${fleck.driftDelaySec}s`,
              }}
            />
          ))
        ) : motionLayer.kind === 'soft-snow' ? (
          motionLayer.flakes.slice(0, 20).map((snow) =>
            snow.isCross ? (
              <g key={snow.id} transform={`translate(${snow.x} ${snow.y}) rotate(${snow.tiltDeg})`}>
                <path
                  className="sky-ambient__snow"
                  d={`M ${-snow.size * 1.2} 0 L ${snow.size * 1.2} 0 M 0 ${-snow.size * 1.2} L 0 ${snow.size * 1.2}`}
                  stroke={motionLayer.soft}
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  style={{
                    '--snow-op': Math.min(0.75, snow.opacity * 1.7),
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
                r={snow.size * 1.25}
                fill={motionLayer.soft}
                style={{
                  '--snow-op': Math.min(0.75, snow.opacity * 1.7),
                  '--snow-dx': `${snow.driftDx}px`,
                  '--snow-dy': `${snow.driftDy}px`,
                  '--snow-dur': `${snow.driftDurSec}s`,
                  '--snow-delay': `${snow.driftDelaySec}s`,
                }}
              />
            ),
          )
        ) : motionLayer.kind === 'rain-threads' ? (
          <>
            {motionLayer.drops.slice(0, 14).map((drop) => (
              <line
                key={drop.id}
                className="sky-ambient__rain-drop"
                x1={drop.x}
                y1={drop.y}
                x2={drop.x - drop.len * 0.14}
                y2={drop.y + drop.len}
                stroke={motionLayer.soft}
                strokeWidth="1.25"
                strokeDasharray="3 4"
                strokeLinecap="round"
                style={{
                  '--rain-op': Math.min(0.68, drop.opacity * 1.7),
                  '--rain-dy': `${drop.fallDy}px`,
                  '--rain-dur': `${drop.durSec}s`,
                  '--rain-delay': `${drop.delaySec}s`,
                }}
              />
            ))}
            {motionLayer.ripples.slice(0, 4).map((rp) => (
              <ellipse
                key={rp.id}
                className="sky-ambient__ripple-ring"
                cx={rp.x}
                cy={rp.y}
                rx={rp.r}
                ry={rp.r * 0.4}
                fill="none"
                stroke={motionLayer.soft}
                strokeWidth="1.15"
                strokeDasharray="3 4"
                style={{
                  '--ripple-op': Math.min(0.6, rp.opacity * 1.6),
                  '--ripple-dur': `${rp.durSec}s`,
                  '--ripple-delay': `${rp.delaySec}s`,
                }}
              />
            ))}
          </>
        ) : motionLayer.kind === 'hearth-embers' ? (
          motionLayer.embers.map((em) => (
            <circle
              key={em.id}
              className="sky-ambient__ember"
              cx={em.x}
              cy={em.y}
              r={em.r * 1.35}
              fill={em.isAccent ? motionLayer.accent : motionLayer.soft}
              style={{
                '--ember-op': Math.min(0.82, em.opacity * 1.65),
                '--ember-dx': `${em.swayDx}px`,
                '--ember-dy': `${em.riseDy}px`,
                '--ember-dur': `${em.durSec}s`,
                '--ember-delay': `${em.delaySec}s`,
              }}
            />
          ))
        ) : motionLayer.kind === 'floating-lanterns' ? (
          motionLayer.lanterns.map((lt) => (
            <g key={lt.id} transform={`translate(${lt.x} ${lt.y}) rotate(${lt.tiltDeg})`}>
              <g
                className="sky-ambient__lantern-float"
                style={{
                  '--lantern-op': Math.min(0.72, lt.opacity * 1.55),
                  '--lantern-dx': `${lt.swayDx}px`,
                  '--lantern-dy': `${lt.riseDy}px`,
                  '--lantern-dur': `${lt.durSec}s`,
                  '--lantern-delay': `${lt.delaySec}s`,
                }}
              >
                {lt.bodyPaths.map((info, pIdx) => (
                  <path key={pIdx} d={info.d} fill="none" stroke={info.stroke || motionLayer.accent} strokeWidth={info.strokeWidth || 1.1} strokeLinecap="round" strokeLinejoin="round" />
                ))}
                <circle cx="0" cy="0" r="2.2" fill={motionLayer.accent} />
              </g>
            </g>
          ))
        ) : motionLayer.kind === 'dandelion-seeds' ? (
          motionLayer.seeds.map((dd) => (
            <g key={dd.id} transform={`translate(${dd.x} ${dd.y}) rotate(${dd.tiltDeg})`}>
              <g
                className="sky-ambient__dandelion"
                style={{
                  '--dd-op': Math.min(0.7, dd.opacity * 1.6),
                  '--dd-dx': `${dd.driftDx}px`,
                  '--dd-dy': `${dd.driftDy}px`,
                  '--dd-dur': `${dd.durSec}s`,
                  '--dd-delay': `${dd.delaySec}s`,
                }}
              >
                {dd.paths.map((info, pIdx) => (
                  <path key={pIdx} d={info.d} fill="none" stroke={info.stroke || motionLayer.soft} strokeWidth="0.95" strokeLinecap="round" />
                ))}
                <circle cx="0" cy={dd.size * 1.4} r="1.4" fill={motionLayer.accent} />
              </g>
            </g>
          ))
        ) : motionLayer.kind === 'tide-ripples' ? (
          <>
            {motionLayer.rings.slice(0, 5).map((ring) => (
              <ellipse
                key={ring.id}
                className="sky-ambient__ripple-ring"
                cx={ring.x}
                cy={ring.y}
                rx={ring.rx}
                ry={ring.ry}
                fill="none"
                stroke={motionLayer.soft}
                strokeWidth="1.2"
                strokeDasharray="4 5"
                style={{
                  '--ripple-op': Math.min(0.62, ring.opacity * 1.65),
                  '--ripple-dur': `${ring.durSec}s`,
                  '--ripple-delay': `${ring.delaySec}s`,
                }}
              />
            ))}
            {motionLayer.dashes.slice(0, 9).map((dash) => (
              <line
                key={dash.id}
                className="sky-ambient__tide-dash"
                x1={dash.x}
                y1={dash.y}
                x2={dash.x + dash.len}
                y2={dash.y}
                stroke={motionLayer.accent}
                strokeWidth="1.15"
                strokeDasharray="5 4"
                strokeLinecap="round"
                style={{
                  '--td-op': Math.min(0.58, dash.opacity * 1.6),
                  '--td-dx': `${dash.dx}px`,
                  '--td-dur': `${dash.durSec}s`,
                  '--td-delay': `${dash.delaySec}s`,
                }}
              />
            ))}
          </>
        ) : motionLayer.kind === 'glimmer-motes' ? (
          motionLayer.motes.slice(0, 16).map((gm) =>
            gm.isStar ? (
              <path
                key={gm.id}
                className="sky-ambient__glimmer"
                d={`M ${-gm.size * 1.2} 0 L ${gm.size * 1.2} 0 M 0 ${-gm.size * 1.3} L 0 ${gm.size * 1.3}`}
                transform={`translate(${gm.x} ${gm.y})`}
                stroke={gm.isAccent ? motionLayer.accent : motionLayer.soft}
                strokeWidth="1.2"
                strokeLinecap="round"
                style={{
                  '--gm-op': Math.min(0.75, gm.opacity * 1.7),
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
                r={gm.size * 1.2}
                fill={gm.isAccent ? motionLayer.accent : motionLayer.soft}
                style={{
                  '--gm-op': Math.min(0.75, gm.opacity * 1.7),
                  '--gm-dy': `${gm.driftDy}px`,
                  '--gm-dur': `${gm.durSec}s`,
                  '--gm-delay': `${gm.delaySec}s`,
                }}
              />
            ),
          )
        ) : null}
      </svg>

      {/* Miniature sky chrome so users see how stars & text read live */}
      <div className="custom-theme-preview__content">
        <div className="custom-theme-preview__head">
          <span className="custom-theme-preview__title" style={{ color: thread }}>
            {theme.name}
          </span>
          <svg
            width="136"
            height="10"
            viewBox="0 0 136 10"
            aria-hidden="true"
            focusable="false"
          >
            {sampleStars.underlinePaths.map((info, i) => (
              <path
                key={i}
                d={info.d}
                fill="none"
                stroke={info.stroke || sampleStars.safeGold}
                strokeWidth={info.strokeWidth || 1.6}
                strokeDasharray="6 4"
                strokeLinecap="round"
              />
            ))}
          </svg>
          <span className="custom-theme-preview__sub" style={{ color: threadSoft }}>
            Sunday, Dec 13
          </span>
        </div>

        <div className="custom-theme-preview__stars" aria-hidden="true">
          {sampleStars.stars.map((st, idx) => (
            <svg
              key={idx}
              className="custom-theme-preview__star"
              width={st.size}
              height={st.size}
              viewBox="-16 -16 32 32"
              style={{ left: `${st.x}%`, top: `${st.y}%` }}
            >
              {st.paths.map((info, pIdx) => (
                <path
                  key={pIdx}
                  d={info.d}
                  fill={info.fill && info.fill !== 'none' ? info.fill : 'none'}
                  stroke={info.stroke || st.stroke}
                  strokeWidth={info.strokeWidth || 1.4}
                  strokeDasharray={st.filled ? undefined : '4 3'}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
            </svg>
          ))}
        </div>

        <div className="custom-theme-preview__bottom">
          <span
            className="custom-theme-preview__pill"
            style={{
              backgroundColor: actionFill,
              color: actionText,
            }}
          >
            Stitch it
          </span>
        </div>
      </div>
    </div>
  );
}

export function CustomThemeCreator({ initialTheme = null, onSaved, onCancel }) {
  const uid = useId();
  const fileRef = useRef(null);
  const { saveUserTheme } = useTheme();

  const meta = initialTheme?.customMeta;
  const [name, setName] = useState(initialTheme?.name ?? DEFAULT_CUSTOM_THEME_INPUT.name);
  const [cloth, setCloth] = useState(
    meta?.cloth ?? initialTheme?.colors?.cloth ?? DEFAULT_CUSTOM_THEME_INPUT.cloth,
  );
  const [thread, setThread] = useState(
    meta?.thread ?? initialTheme?.colors?.thread ?? DEFAULT_CUSTOM_THEME_INPUT.thread,
  );
  const [accent, setAccent] = useState(
    meta?.accent ?? initialTheme?.colors?.threadGold ?? DEFAULT_CUSTOM_THEME_INPUT.accent,
  );
  const [actionFill, setActionFill] = useState(
    meta?.actionFill ??
      initialTheme?.craft?.patch?.actionFill ??
      DEFAULT_CUSTOM_THEME_INPUT.actionFill,
  );
  const [decorationMode, setDecorationMode] = useState(
    meta?.decorationMode ??
      (initialTheme?.animation?.ambient?.kind === 'custom-canvas' ? 'custom' : 'builtin'),
  );
  const [ambientKind, setAmbientKind] = useState(
    meta?.builtInAmbientKind ??
      (meta?.ambientKind && meta.ambientKind !== 'custom-canvas'
        ? meta.ambientKind
        : initialTheme?.animation?.ambient?.kind &&
            initialTheme.animation.ambient.kind !== 'custom-canvas'
          ? initialTheme.animation.ambient.kind
          : DEFAULT_CUSTOM_THEME_INPUT.ambientKind),
  );
  const [ambientMotion, setAmbientMotion] = useState(
    meta?.ambientMotion ??
      initialTheme?.animation?.ambient?.motion ??
      DEFAULT_CUSTOM_THEME_INPUT.ambientMotion,
  );
  const motionTouchedRef = useRef(Boolean(meta?.ambientMotion || initialTheme));
  const nameManuallyEditedRef = useRef(Boolean(initialTheme));
  const [customStrokes, setCustomStrokes] = useState(
    meta?.customStrokes ?? initialTheme?.animation?.ambient?.customStrokes ?? [],
  );
  const [customStickers, setCustomStickers] = useState(
    meta?.customStickers ?? initialTheme?.animation?.ambient?.customStickers ?? [],
  );
  const [canvasModalOpen, setCanvasModalOpen] = useState(false);

  useEffect(() => {
    if (!canvasModalOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        setCanvasModalOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [canvasModalOpen]);
  const [bgImage, setBgImage] = useState(
    meta?.backgroundImageDataUrl ?? null,
  );
  const [setAsDefault, setSetAsDefault] = useState(false);
  const [busyImage, setBusyImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const previewTheme = useMemo(
    () =>
      buildCustomThemeObject({
        id: initialTheme?.id ?? 'preview',
        name: name.trim() || 'My custom cloth',
        cloth,
        thread,
        accent,
        actionFill,
        decorationMode,
        ambientKind,
        ambientMotion,
        customStrokes,
        customStickers,
        backgroundImageDataUrl: bgImage,
        createdAt: initialTheme?.createdAt ?? 0,
        updatedAt: 0,
      }),
    [
      accent,
      actionFill,
      ambientKind,
      ambientMotion,
      bgImage,
      cloth,
      customStickers,
      customStrokes,
      decorationMode,
      initialTheme?.createdAt,
      initialTheme?.id,
      name,
      thread,
    ],
  );

  const textContrast = useMemo(
    () => getContrastRatio(previewTheme.colors.cloth, previewTheme.colors.thread),
    [previewTheme.colors.cloth, previewTheme.colors.thread],
  );

  const handleRandomize = () => {
    uiSounds.playTap();
    setErrorMsg(null);
    const next = generateRandomThemeInput();
    setCloth(next.cloth);
    setThread(next.thread);
    setAccent(next.accent);
    setActionFill(next.actionFill);
    setAmbientKind(next.ambientKind);
    setAmbientMotion(next.ambientMotion);
    motionTouchedRef.current = true;
    if (!nameManuallyEditedRef.current) {
      setName(next.name);
    }
    if (!(decorationMode === 'custom' && (customStrokes.length > 0 || customStickers.length > 0))) {
      setDecorationMode('builtin');
    }
  };

  const handleImagePick = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setBusyImage(true);
    try {
      const dataUrl = await prepareThemeBackgroundImage(file);
      setBgImage(dataUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not use that image.');
    } finally {
      setBusyImage(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMsg('Give your custom cloth a name first.');
      return;
    }

    setErrorMsg(null);
    setSaving(true);
    uiSounds.playTap();
    try {
      const now = Date.now();
      const built = buildCustomThemeObject({
        id: initialTheme?.id,
        name: trimmedName,
        cloth,
        thread,
        accent,
        actionFill,
        decorationMode,
        ambientKind,
        ambientMotion,
        customStrokes,
        customStickers,
        backgroundImageDataUrl: bgImage,
        createdAt: initialTheme?.createdAt ?? now,
        updatedAt: now,
      });
      await saveUserTheme(built, { applyToMonth: true, setAsDefault });
      onSaved?.(built);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not save your custom theme.',
      );
      setSaving(false);
    }
  };

  return (
    <form className="custom-theme-form" onSubmit={handleSubmit} noValidate>
      <div className="custom-theme-form__top">
        <h3 className="custom-theme-form__heading">
          {initialTheme ? 'Edit custom cloth' : 'Make your own cloth'}
        </h3>
        <div className="custom-theme-form__top-actions">
          <button
            type="button"
            className="custom-theme-form__randomize"
            onClick={handleRandomize}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="4" y="4" width="16" height="16" rx="3" />
              <circle cx="9" cy="9" r="1.2" fill="currentColor" stroke="none" />
              <circle cx="15" cy="9" r="1.2" fill="currentColor" stroke="none" />
              <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
              <circle cx="9" cy="15" r="1.2" fill="currentColor" stroke="none" />
              <circle cx="15" cy="15" r="1.2" fill="currentColor" stroke="none" />
            </svg>
            <span>Randomize</span>
          </button>
          <button
            type="button"
            className="custom-theme-form__cancel"
            onClick={() => {
              uiSounds.playTap();
              onCancel?.();
            }}
          >
            Cancel
          </button>
        </div>
      </div>

      {/* Live miniature sky preview */}
      <LiveThemeSkyPreview
        theme={previewTheme}
        decorationMode={decorationMode}
        ambientKind={ambientKind}
        ambientMotion={ambientMotion}
        customStrokes={customStrokes}
        customStickers={customStickers}
      />

      <div className="custom-theme-form__field">
        <label htmlFor={`${uid}-name`} className="custom-theme-form__label">
          Cloth name
        </label>
        <input
          id={`${uid}-name`}
          type="text"
          maxLength={36}
          className="custom-theme-form__input"
          placeholder="e.g. Rainy window, Rose dusk…"
          value={name}
          onChange={(e) => {
            nameManuallyEditedRef.current = Boolean(e.target.value.trim());
            setName(e.target.value);
            setErrorMsg(null);
          }}
        />
      </div>

      <div className="custom-theme-form__colors">
        <label className="custom-theme-color-pick">
          <input
            type="color"
            value={cloth}
            onChange={(e) => setCloth(e.target.value)}
          />
          <span>
            <strong>Cloth</strong>
            <small>{cloth}</small>
          </span>
        </label>

        <label className="custom-theme-color-pick">
          <input
            type="color"
            value={thread}
            onChange={(e) => setThread(e.target.value)}
          />
          <span>
            <strong>Ink &amp; stars</strong>
            <small>{thread}</small>
          </span>
        </label>

        <label className="custom-theme-color-pick">
          <input
            type="color"
            value={accent}
            onChange={(e) => setAccent(e.target.value)}
          />
          <span>
            <strong>Accent</strong>
            <small>{accent}</small>
          </span>
        </label>

        <label className="custom-theme-color-pick">
          <input
            type="color"
            value={actionFill}
            onChange={(e) => setActionFill(e.target.value)}
          />
          <span>
            <strong>Button wash</strong>
            <small>{actionFill}</small>
          </span>
        </label>
      </div>

      {textContrast < 4.5 ? (
        <p className="custom-theme-form__warn" role="status">
          Ink contrast is soft ({textContrast}:1). Darker or lighter text will be easier to read.
        </p>
      ) : null}

      <div
        className="custom-theme-form__ambient"
        role="group"
        aria-labelledby={`${uid}-decoration-label`}
      >
        <span id={`${uid}-decoration-label`} className="custom-theme-form__label">
          Background decoration
        </span>
        <div className="custom-theme-form__mode-toggle" role="group" aria-label="Decoration mode">
          <button
            type="button"
            aria-pressed={decorationMode === 'builtin'}
            className={
              decorationMode === 'builtin'
                ? 'custom-theme-chip custom-theme-chip--active'
                : 'custom-theme-chip'
            }
            onClick={() => {
              uiSounds.playTap();
              setDecorationMode('builtin');
            }}
          >
            Built-in
          </button>
          <button
            type="button"
            aria-pressed={decorationMode === 'custom'}
            className={
              decorationMode === 'custom'
                ? 'custom-theme-chip custom-theme-chip--active'
                : 'custom-theme-chip'
            }
            onClick={() => {
              uiSounds.playTap();
              setDecorationMode('custom');
            }}
          >
            Custom
          </button>
        </div>

        {decorationMode === 'builtin' ? (
          <ScrapbookOptionCarousel
            options={CUSTOM_AMBIENT_OPTIONS}
            value={ambientKind}
            onChange={(id) => {
              setAmbientKind(id);
              if (!motionTouchedRef.current) {
                setAmbientMotion(getDefaultMotionForAmbientKind(id));
              }
            }}
            kind="decoration"
            colors={previewTheme.colors}
            ariaLabel="Built-in background decoration"
          />
        ) : (
          <div className="custom-theme-form__custom-box">
            <p className="custom-theme-form__custom-summary">
              {customStrokes.length === 0 && customStickers.length === 0
                ? 'No custom artwork yet. Open the full canvas to sketch or place stickers.'
                : `${customStrokes.length} ${customStrokes.length === 1 ? 'stroke' : 'strokes'} · ${customStickers.length} ${customStickers.length === 1 ? 'sticker' : 'stickers'} on this cloth`}
            </p>
            <div className="custom-theme-form__img-actions">
              <button
                type="button"
                className="custom-theme-chip custom-theme-chip--active"
                onClick={() => {
                  uiSounds.playTap();
                  setCanvasModalOpen(true);
                }}
              >
                {customStrokes.length === 0 && customStickers.length === 0
                  ? 'Open sketch & sticker canvas'
                  : 'Edit canvas artwork'}
              </button>
              {customStrokes.length > 0 || customStickers.length > 0 ? (
                <button
                  type="button"
                  className="custom-theme-form__cancel"
                  onClick={() => {
                    uiSounds.playTap();
                    setCustomStrokes([]);
                    setCustomStickers([]);
                  }}
                >
                  Clear artwork
                </button>
              ) : null}
            </div>
          </div>
        )}
      </div>

      {canvasModalOpen && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="custom-canvas-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Decorate custom cloth"
            >
              <div className="custom-canvas-modal__header">
                <h3 className="custom-canvas-modal__title">Decorate cloth</h3>
                <button
                  type="button"
                  className="custom-canvas-modal__done"
                  onClick={() => {
                    uiSounds.playTap();
                    setCanvasModalOpen(false);
                  }}
                >
                  Done
                </button>
              </div>
              <div className="custom-canvas-modal__scroll">
                <div className="custom-canvas-modal__inner">
                  <ScrapbookDrawPad
                    strokes={customStrokes}
                    stickers={customStickers}
                    onChange={({ strokes, stickers }) => {
                      setCustomStrokes(strokes);
                      setCustomStickers(stickers);
                    }}
                    palette={{
                      ...previewTheme.colors,
                      extraSwatches: previewTheme.dayShape.threadPalette,
                    }}
                    backgroundImage={previewTheme.background.image}
                    scrim={previewTheme.background.scrim}
                    aspectRatio="9 / 14"
                    showSafeZone={true}
                    hintText="Sketch around the margins or place stickers onto your cloth."
                    ariaLabel="Custom cloth background sketch and sticker canvas"
                  />
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}

      <div
        className="custom-theme-form__ambient"
        role="group"
        aria-labelledby={`${uid}-motion-label`}
      >
        <span id={`${uid}-motion-label`} className="custom-theme-form__label">
          Background animation
        </span>
        <ScrapbookOptionCarousel
          options={BACKGROUND_ANIMATION_OPTIONS}
          value={ambientMotion}
          onChange={(id) => {
            motionTouchedRef.current = true;
            setAmbientMotion(id);
          }}
          kind="animation"
          colors={previewTheme.colors}
          ariaLabel="Background animation"
        />
      </div>

      <div className="custom-theme-form__field">
        <span className="custom-theme-form__label">Optional background image</span>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="custom-theme-form__file-hidden"
          onChange={handleImagePick}
        />
        <div className="custom-theme-form__img-actions">
          <button
            type="button"
            className="custom-theme-chip"
            disabled={busyImage}
            onClick={() => fileRef.current?.click()}
          >
            {busyImage ? 'Preparing image…' : bgImage ? 'Replace image' : 'Add image'}
          </button>
          {bgImage ? (
            <button
              type="button"
              className="custom-theme-form__cancel"
              onClick={() => setBgImage(null)}
            >
              Remove image
            </button>
          ) : null}
        </div>
      </div>

      <label className="custom-theme-form__check">
        <input
          type="checkbox"
          checked={setAsDefault}
          onChange={(e) => setSetAsDefault(e.target.checked)}
        />
        <span>Use as default for new months</span>
      </label>

      {errorMsg ? (
        <p className="custom-theme-form__error" role="alert">
          {errorMsg}
        </p>
      ) : null}

      <div className="custom-theme-form__submit-wrap">
        <RoughPatch seed={211} tone="gold">
          <button
            type="submit"
            className="custom-theme-form__submit-btn"
            disabled={saving || busyImage}
          >
            {saving ? 'Saving cloth…' : initialTheme ? 'Save changes' : 'Save & apply cloth'}
          </button>
        </RoughPatch>
      </div>
    </form>
  );
}
