import rough from 'roughjs';
import {
  ensureVisibleInkColor,
  getRelativeLuminance,
  mixHex,
} from './colorContrast.js';
import { formatDateKeyParts, formatStitchTime } from './keepsakeDate.js';
import { getPhotoRotationDeg, normalizePhotoLayout } from './mediaLayout.js';
import { formatDuration } from './mediaUtils.js';
import { getStarSeed } from './starField.js';
import {
  CARD_WIDTH,
  computeStarCardLayout,
  computeTagPlacement,
  DEFAULT_FRAME_ID,
  resolveWaxSealCorner,
  wrapTextLines,
} from './starImageFrames.js';
import {
  buildStickerRoughPaths,
  normalizeScrapbookStickers,
  normalizeScrapbookStrokes,
  resolveScrapbookColor,
} from './stickers.js';
import { resolveThreadColor } from '../themes/themeSchema.js';

function seededNoise(seed, index) {
  const value = Math.sin(seed * 91.3458 + index * 47.153) * 43758.5453;
  return (value - Math.floor(value)) * 2 - 1;
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((resolve) => {
      setTimeout(resolve, ms);
    }),
  ]);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image'));
    img.src = src;
  });
}

function captureVideoFirstFrame(objectUrl) {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;

    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      video.onloadeddata = null;
      video.onerror = null;
      video.removeAttribute('src');
      video.load();
      fn(value);
    };

    const timer = setTimeout(() => {
      finish(reject, new Error('Video frame timeout'));
    }, 2500);

    video.onloadeddata = () => {
      clearTimeout(timer);
      const w = video.videoWidth || 480;
      const h = video.videoHeight || 360;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        finish(reject, new Error('No canvas context for video frame'));
        return;
      }
      try {
        ctx.drawImage(video, 0, 0, w, h);
        finish(resolve, { image: canvas, width: w, height: h });
      } catch (err) {
        finish(reject, err);
      }
    };

    video.onerror = () => {
      clearTimeout(timer);
      finish(reject, new Error('Video decode failed'));
    };

    video.src = objectUrl;
  });
}

function buildStarVertices(pointsCount, innerRatio, jitter, seed, outerRadius, cx = 0, cy = 0) {
  const innerRadius = outerRadius * innerRatio;
  const tilt = (((seed % 240) / 240) - 0.5) * 0.44;
  const startAngle = -Math.PI / 2 + tilt;
  const step = Math.PI / pointsCount;
  const vertices = [];

  for (let i = 0; i < pointsCount * 2; i += 1) {
    const baseRadius = i % 2 === 0 ? outerRadius : innerRadius;
    const radiusScale = 1 + seededNoise(seed, i * 2) * jitter;
    const angleShift = seededNoise(seed, i * 2 + 1) * (jitter * 0.45);
    const radius = baseRadius * radiusScale;
    const angle = startAngle + i * step + angleShift;
    vertices.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius]);
  }
  return vertices;
}

function drawRoundedRectPath(ctx, x, y, width, height, radius) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawRoughDrawable(
  ctx,
  generator,
  drawable,
  { stroke, fill, strokeWidth, dash, opacity = 1 } = {},
) {
  const paths = generator.toPaths(drawable);
  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const info of paths) {
    const path = new Path2D(info.d);
    const resolvedFill = fill !== undefined ? fill : info.fill;
    if (resolvedFill && resolvedFill !== 'none') {
      ctx.fillStyle = resolvedFill;
      ctx.fill(path);
    }
    const resolvedStroke = stroke !== undefined ? stroke : info.stroke;
    if (resolvedStroke && resolvedStroke !== 'none') {
      ctx.strokeStyle = resolvedStroke;
      ctx.lineWidth = strokeWidth ?? info.strokeWidth ?? 1.6;
      ctx.setLineDash(Array.isArray(dash) ? dash : []);
      ctx.stroke(path);
    }
  }
  ctx.restore();
}

function drawCornerTack(ctx, generator, x, y, seed, color, size = 24) {
  const half = size / 2;
  drawRoughDrawable(
    ctx,
    generator,
    generator.line(x - half * 0.72, y + half * 0.65, x + half * 0.65, y - half * 0.72, {
      seed,
      roughness: 1.35,
      stroke: color,
      strokeWidth: 2.2,
      disableMultiStroke: true,
    }),
    { stroke: color, strokeWidth: 2.2 },
  );
  drawRoughDrawable(
    ctx,
    generator,
    generator.line(x - half * 0.45, y - half * 0.52, x + half * 0.52, y + half * 0.45, {
      seed: seed + 7,
      roughness: 1.35,
      stroke: color,
      strokeWidth: 2.0,
      disableMultiStroke: true,
    }),
    { stroke: color, strokeWidth: 2.0 },
  );
}

function drawSpark(ctx, cx, cy, r, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  const inner = r * 0.25;
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + inner, cy - inner);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx + inner, cy + inner);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - inner, cy + inner);
  ctx.lineTo(cx - r, cy);
  ctx.lineTo(cx - inner, cy - inner);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCoverImage(ctx, img, x, y, width, height) {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH) return;
  const srcRatio = srcW / srcH;
  const dstRatio = width / height;
  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;
  if (srcRatio > dstRatio) {
    sw = srcH * dstRatio;
    sx = (srcW - sw) / 2;
  } else {
    sh = srcW / dstRatio;
    sy = (srcH - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, width, height);
}

function splitMedia(media = []) {
  const sketchItem = media.find((item) => item.type === 'sketch') ?? null;
  const canvasMedia = media.filter(
    (item) =>
      (item.type === 'photo' || item.type === 'video') &&
      (item.meta?.layout?.inCanvas || Boolean(sketchItem) || item.type === 'video'),
  );
  const standalonePhotos = media.filter(
    (item) => item.type === 'photo' && !canvasMedia.includes(item),
  );
  const voiceNotes = media.filter((item) => item.type === 'voice');
  return { sketchItem, canvasMedia, standalonePhotos, voiceNotes };
}

function resolveVoiceDurationLabel(item) {
  if (typeof item?.meta?.durationMs === 'number') {
    return formatDuration(item.meta.durationMs);
  }
  if (typeof item?.meta?.durationSec === 'number') {
    return formatDuration(item.meta.durationSec * 1000);
  }
  return null;
}

export async function ensureExportFontsReady() {
  if (typeof document === 'undefined' || !document.fonts) return;
  const loads = [
    document.fonts.load('400 72px "Reenie Beanie"'),
    document.fonts.load('400 36px "Alegreya"'),
    document.fonts.load('italic 400 30px "Alegreya"'),
    document.fonts.load('400 26px "Alegreya Sans"'),
    document.fonts.load('500 26px "Alegreya Sans"'),
  ].map((p) => p.catch(() => {}));

  await withTimeout(Promise.all([document.fonts.ready, ...loads]), 1500);
}

export async function loadStarExportAssets({ media = [], theme, friendSketch = null } = {}) {
  const objectUrls = [];
  const mediaFrames = new Map();
  let weaveImage = null;

  const { sketchItem } = splitMedia(media);

  const bgImageSrc = theme?.background?.image;
  const weaveTask = bgImageSrc
    ? loadImage(bgImageSrc)
        .then((img) => {
          weaveImage = img;
        })
        .catch(() => {
          weaveImage = null;
        })
    : Promise.resolve();

  const sketchTask = (async () => {
    if (friendSketch && typeof friendSketch === 'object') {
      return {
        strokes: normalizeScrapbookStrokes(friendSketch.strokes),
        stickers: normalizeScrapbookStickers(friendSketch.stickers),
      };
    }
    const metaStrokes = normalizeScrapbookStrokes(sketchItem?.meta?.strokes);
    const metaStickers = normalizeScrapbookStickers(sketchItem?.meta?.stickers);
    if (metaStrokes.length > 0 || metaStickers.length > 0 || !sketchItem?.blob) {
      return { strokes: metaStrokes, stickers: metaStickers };
    }
    try {
      const raw = await sketchItem.blob.text();
      const parsed = JSON.parse(raw);
      return {
        strokes: normalizeScrapbookStrokes(parsed?.strokes),
        stickers: normalizeScrapbookStickers(parsed?.stickers),
      };
    } catch {
      return { strokes: [], stickers: [] };
    }
  })();

  const mediaTasks = media
    .filter((item) => (item.type === 'photo' || item.type === 'video') && item.blob)
    .map(async (item) => {
      const objectUrl = URL.createObjectURL(item.blob);
      objectUrls.push(objectUrl);
      try {
        if (item.type === 'video') {
          const frame = await captureVideoFirstFrame(objectUrl);
          mediaFrames.set(item.id, { ...frame, isVideo: true, failed: false });
        } else {
          const img = await loadImage(objectUrl);
          mediaFrames.set(item.id, {
            image: img,
            width: img.naturalWidth || img.width || 4,
            height: img.naturalHeight || img.height || 3,
            isVideo: false,
            failed: false,
          });
        }
      } catch {
        mediaFrames.set(item.id, {
          image: null,
          width: item.meta?.width || 4,
          height: item.meta?.height || 3,
          isVideo: item.type === 'video',
          failed: true,
        });
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    });

  const [, sketchData] = await Promise.all([weaveTask, sketchTask, ...mediaTasks]);

  return {
    weaveImage,
    mediaFrames,
    sketchData,
    cleanup() {
      for (const url of objectUrls) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignore already revoked URLs
        }
      }
    },
  };
}

function drawClothBackground(ctx, width, height, theme, weaveImage) {
  const { colors, background } = theme;
  ctx.fillStyle = colors.cloth;
  ctx.fillRect(0, 0, width, height);

  if (weaveImage) {
    ctx.save();
    ctx.globalAlpha = background?.opacity ?? 0.85;
    const pattern = ctx.createPattern(weaveImage, 'repeat');
    if (pattern) {
      if (typeof DOMMatrix === 'function' && typeof pattern.setTransform === 'function') {
        pattern.setTransform(new DOMMatrix().scale(1.65, 1.65));
      }
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  }

  if (background?.scrim) {
    ctx.save();
    ctx.fillStyle = background.scrim;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  if (background?.edgeFolds) {
    const edgeColor = colors.clothShadow;
    const topGrad = ctx.createLinearGradient(0, 0, 0, 120);
    topGrad.addColorStop(0, edgeColor);
    topGrad.addColorStop(1, 'transparent');
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, width, 120);

    const botGrad = ctx.createLinearGradient(0, height - 140, 0, height);
    botGrad.addColorStop(0, 'transparent');
    botGrad.addColorStop(1, edgeColor);
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, height - 140, width, 140);

    const leftGrad = ctx.createLinearGradient(0, 0, 96, 0);
    leftGrad.addColorStop(0, edgeColor);
    leftGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, 96, height);

    const rightGrad = ctx.createLinearGradient(width - 96, 0, width, 0);
    rightGrad.addColorStop(0, 'transparent');
    rightGrad.addColorStop(1, edgeColor);
    ctx.fillStyle = rightGrad;
    ctx.fillRect(width - 96, 0, 96, height);
    ctx.restore();
  }
}

function drawScallopedStampPath(ctx, rect, notchRadius = 11, spacing = 34) {
  const { x, y, width, height } = rect;
  const xCount = Math.max(4, Math.round(width / spacing));
  const yCount = Math.max(4, Math.round(height / spacing));
  const dx = width / xCount;
  const dy = height / yCount;

  ctx.beginPath();
  ctx.moveTo(x, y);

  for (let i = 0; i < xCount; i += 1) {
    const cx = x + dx * i + dx / 2;
    ctx.lineTo(cx - notchRadius, y);
    ctx.arc(cx, y, notchRadius, Math.PI, 0, true);
    ctx.lineTo(x + dx * (i + 1), y);
  }
  for (let i = 0; i < yCount; i += 1) {
    const cy = y + dy * i + dy / 2;
    ctx.lineTo(x + width, cy - notchRadius);
    ctx.arc(x + width, cy, notchRadius, -Math.PI / 2, Math.PI / 2, true);
    ctx.lineTo(x + width, y + dy * (i + 1));
  }
  for (let i = xCount - 1; i >= 0; i -= 1) {
    const cx = x + dx * i + dx / 2;
    ctx.lineTo(cx + notchRadius, y + height);
    ctx.arc(cx, y + height, notchRadius, 0, Math.PI, true);
    ctx.lineTo(x + dx * i, y + height);
  }
  for (let i = yCount - 1; i >= 0; i -= 1) {
    const cy = y + dy * i + dy / 2;
    ctx.lineTo(x, cy + notchRadius);
    ctx.arc(x, cy, notchRadius, Math.PI / 2, -Math.PI / 2, true);
    ctx.lineTo(x, y + dy * i);
  }
  ctx.closePath();
}

function drawFrameBackLayer(ctx, layout, theme, seed) {
  const { frame, frameRect } = layout;
  const { colors } = theme;
  const isLight = getRelativeLuminance(colors.cloth) > 0.35;

  if (frame.id === 'polaroid-keepsake') {
    const matColor = isLight
      ? mixHex(colors.clothLight, colors.thread, 0.08)
      : mixHex(colors.clothLight, colors.thread, 0.14);
    ctx.save();
    ctx.fillStyle = matColor;
    drawRoundedRectPath(ctx, frameRect.x, frameRect.y, frameRect.width, frameRect.height, 14);
    ctx.shadowColor = colors.clothShadow;
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
    ctx.fill();
    ctx.restore();

    const winPad = 24;
    const winX = frameRect.x + winPad;
    const winY = frameRect.y + winPad;
    const winW = frameRect.width - winPad * 2;
    const winH = layout.footerBandTopY - frameRect.y - winPad + 8;

    ctx.save();
    drawRoundedRectPath(ctx, winX, winY, winW, winH, 6);
    ctx.fillStyle = colors.cloth;
    ctx.fill();
    ctx.strokeStyle = mixHex(colors.clothShadow, colors.cloth, 0.45);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (frame.id === 'postage-stamp') {
    ctx.save();
    ctx.fillStyle = mixHex(colors.clothShadow, colors.cloth, 0.55);
    ctx.fillRect(0, 0, layout.cardWidth, layout.totalHeight);
    ctx.shadowColor = colors.clothShadow;
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    drawScallopedStampPath(ctx, frameRect, 11, 36);
    ctx.fillStyle = colors.cloth;
    ctx.fill();
    ctx.restore();
    return;
  }

  if (frame.id === 'washi-tape') {
    ctx.save();
    ctx.fillStyle = mixHex(colors.clothShadow, colors.cloth, 0.48);
    ctx.fillRect(0, 0, layout.cardWidth, layout.totalHeight);
    ctx.translate(layout.cardWidth / 2, layout.totalHeight / 2);
    ctx.rotate(seededNoise(seed, 41) * 0.012);
    ctx.translate(-layout.cardWidth / 2, -layout.totalHeight / 2);
    ctx.shadowColor = colors.clothShadow;
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
    drawRoundedRectPath(ctx, frameRect.x, frameRect.y, frameRect.width, frameRect.height, 8);
    ctx.fillStyle = colors.cloth;
    ctx.fill();
    ctx.restore();
    return;
  }

  if (frame.id === 'wax-seal') {
    const paperTint = mixHex(colors.clothLight, colors.cloth, 0.65);
    ctx.save();
    ctx.shadowColor = colors.clothShadow;
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 10;
    drawRoundedRectPath(ctx, frameRect.x, frameRect.y, frameRect.width, frameRect.height, 10);
    ctx.fillStyle = paperTint;
    ctx.fill();
    ctx.restore();

    // Subtle envelope fold creases across the stationery
    const foldY1 = frameRect.y + frameRect.height * 0.34;
    const foldY2 = frameRect.y + frameRect.height * 0.69;
    ctx.save();
    ctx.strokeStyle = mixHex(colors.clothShadow, colors.cloth, 0.4);
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(frameRect.x + 20, foldY1);
    ctx.lineTo(frameRect.x + frameRect.width - 20, foldY1);
    ctx.moveTo(frameRect.x + 20, foldY2);
    ctx.lineTo(frameRect.x + frameRect.width - 20, foldY2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawBotanicalSprig(ctx, generator, originX, originY, angleRad, color, accent, seed) {
  ctx.save();
  ctx.translate(originX, originY);
  ctx.rotate(angleRad);

  drawRoughDrawable(
    ctx,
    generator,
    generator.curve(
      [
        [0, 0],
        [24, -44],
        [64, -76],
        [106, -98],
      ],
      {
        seed,
        roughness: 1.2,
        stroke: color,
        strokeWidth: 2.3,
        disableMultiStroke: true,
      },
    ),
    { stroke: color, strokeWidth: 2.3, opacity: 0.78 },
  );

  const leaves = [
    { x: 26, y: -42, rot: -0.9, rx: 22, ry: 10 },
    { x: 48, y: -58, rot: 0.55, rx: 20, ry: 9 },
    { x: 68, y: -76, rot: -0.75, rx: 19, ry: 8.5 },
    { x: 86, y: -88, rot: 0.5, rx: 16, ry: 7.5 },
  ];

  leaves.forEach((leaf, idx) => {
    ctx.save();
    ctx.translate(leaf.x, leaf.y);
    ctx.rotate(leaf.rot);
    drawRoughDrawable(
      ctx,
      generator,
      generator.ellipse(0, 0, leaf.rx * 2, leaf.ry * 2, {
        seed: seed + 11 + idx * 7,
        roughness: 1.15,
        stroke: color,
        strokeWidth: 1.8,
        fill: accent,
        fillStyle: 'hachure',
        hachureGap: 7,
        fillWeight: 0.9,
        disableMultiStroke: true,
      }),
      { opacity: 0.62 },
    );
    ctx.restore();
  });

  ctx.restore();
}

function drawFrameForegroundLayer(ctx, generator, layout, theme, seed, tagAlign) {
  const { frame, frameRect } = layout;
  const { colors } = theme;
  const gold = ensureVisibleInkColor(colors.threadGold, colors.cloth, 3.0);
  const soft = ensureVisibleInkColor(colors.threadSoft, colors.cloth, 2.6);
  const thread = colors.thread;
  const { x, y, width, height } = frameRect;

  if (frame.id === 'stitched-linen') {
    drawRoughDrawable(
      ctx,
      generator,
      generator.rectangle(x, y, width, height, {
        seed: seed + 101,
        roughness: 1.65,
        bowing: 1.0,
        stroke: gold,
        strokeWidth: 2.4,
        disableMultiStroke: true,
      }),
      { stroke: gold, strokeWidth: 2.4, dash: [12, 9], opacity: 0.8 },
    );
    drawRoughDrawable(
      ctx,
      generator,
      generator.rectangle(x + 14, y + 14, width - 28, height - 28, {
        seed: seed + 109,
        roughness: 1.1,
        stroke: soft,
        strokeWidth: 1.2,
        disableMultiStroke: true,
      }),
      { stroke: soft, strokeWidth: 1.2, opacity: 0.34 },
    );
    drawCornerTack(ctx, generator, x, y, seed + 1, gold, 28);
    drawCornerTack(ctx, generator, x + width, y, seed + 2, gold, 28);
    drawCornerTack(ctx, generator, x, y + height, seed + 3, gold, 28);
    drawCornerTack(ctx, generator, x + width, y + height, seed + 4, gold, 28);
    return;
  }

  if (frame.id === 'postage-stamp') {
    ctx.save();
    drawScallopedStampPath(ctx, frameRect, 11, 36);
    ctx.strokeStyle = soft;
    ctx.globalAlpha = 0.52;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    drawRoughDrawable(
      ctx,
      generator,
      generator.rectangle(x + 26, y + 26, width - 52, height - 52, {
        seed: seed + 115,
        roughness: 1.1,
        stroke: gold,
        strokeWidth: 1.8,
        disableMultiStroke: true,
      }),
      { stroke: gold, strokeWidth: 1.8, dash: [8, 7], opacity: 0.68 },
    );

    // Subtle vintage circular postmark in the top-right corner
    const pmX = x + width - 108;
    const pmY = y + 96;
    ctx.save();
    ctx.strokeStyle = soft;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(pmX, pmY, 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(pmX, pmY, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(pmX - 66, pmY - 12);
    ctx.quadraticCurveTo(pmX - 24, pmY - 24, pmX + 18, pmY - 12);
    ctx.moveTo(pmX - 66, pmY + 8);
    ctx.quadraticCurveTo(pmX - 24, pmY - 4, pmX + 18, pmY + 8);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (frame.id === 'polaroid-keepsake') {
    const winPad = 24;
    const winX = x + winPad;
    const winY = y + winPad;
    const winW = width - winPad * 2;
    const winH = layout.footerBandTopY - y - winPad + 8;
    ctx.save();
    ctx.strokeStyle = soft;
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(winX, winY, winW, winH);
    ctx.restore();

    drawCornerTack(ctx, generator, x + 22, y + 22, seed + 22, gold, 18);
    drawCornerTack(ctx, generator, x + width - 22, y + 22, seed + 23, gold, 18);
    return;
  }

  if (frame.id === 'constellation-map') {
    drawRoughDrawable(
      ctx,
      generator,
      generator.rectangle(x, y, width, height, {
        seed: seed + 131,
        roughness: 0.7,
        stroke: soft,
        strokeWidth: 1.8,
        disableMultiStroke: true,
      }),
      { stroke: soft, strokeWidth: 1.8, opacity: 0.44 },
    );

    const bLen = 48;
    const corners = [
      [x + 16, y + 16, 1, 1],
      [x + width - 16, y + 16, -1, 1],
      [x + 16, y + height - 16, 1, -1],
      [x + width - 16, y + height - 16, -1, -1],
    ];
    ctx.save();
    ctx.strokeStyle = gold;
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.85;
    for (const [cx, cy, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + sy * bLen);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + sx * bLen, cy);
      ctx.stroke();
    }
    ctx.restore();

    // Subtle chart coordinate ticks along vertical edges
    ctx.save();
    ctx.strokeStyle = soft;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1.4;
    for (let ty = y + 84; ty < y + height - 80; ty += 54) {
      const tickLen = (ty - y) % 108 === 84 ? 14 : 7;
      ctx.beginPath();
      ctx.moveTo(x, ty);
      ctx.lineTo(x + tickLen, ty);
      ctx.moveTo(x + width, ty);
      ctx.lineTo(x + width - tickLen, ty);
      ctx.stroke();
    }
    ctx.restore();

    // Faint arc crossing upper sky
    ctx.save();
    ctx.strokeStyle = gold;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.arc(x + width * 0.5, y + 540, width * 0.58, -Math.PI * 0.72, -Math.PI * 0.28);
    ctx.stroke();
    ctx.restore();

    drawSpark(ctx, x + 56, y + 56, 9, gold);
    drawSpark(ctx, x + width - 56, y + height - 56, 8, thread);
    return;
  }

  if (frame.id === 'pressed-herbarium') {
    drawRoughDrawable(
      ctx,
      generator,
      generator.rectangle(x, y, width, height, {
        seed: seed + 141,
        roughness: 1.0,
        stroke: soft,
        strokeWidth: 2.0,
        disableMultiStroke: true,
      }),
      { stroke: soft, strokeWidth: 2.0, opacity: 0.62 },
    );
    drawRoughDrawable(
      ctx,
      generator,
      generator.rectangle(x + 16, y + 16, width - 32, height - 32, {
        seed: seed + 143,
        roughness: 0.85,
        stroke: gold,
        strokeWidth: 1.4,
        disableMultiStroke: true,
      }),
      { stroke: gold, strokeWidth: 1.4, opacity: 0.54 },
    );

    drawBotanicalSprig(ctx, generator, x + 22, y + 132, 0.42, soft, gold, seed + 150);
    drawBotanicalSprig(
      ctx,
      generator,
      x + width - 22,
      y + height - 132,
      Math.PI + 0.42,
      soft,
      gold,
      seed + 170,
    );
    return;
  }

  if (frame.id === 'quilt-patchwork') {
    drawRoughDrawable(
      ctx,
      generator,
      generator.rectangle(x, y, width, height, {
        seed: seed + 181,
        roughness: 1.5,
        stroke: gold,
        strokeWidth: 2.4,
        disableMultiStroke: true,
      }),
      { stroke: gold, strokeWidth: 2.4, dash: [14, 8], opacity: 0.82 },
    );
    drawRoughDrawable(
      ctx,
      generator,
      generator.rectangle(x + 20, y + 20, width - 40, height - 40, {
        seed: seed + 185,
        roughness: 1.3,
        stroke: soft,
        strokeWidth: 1.6,
        disableMultiStroke: true,
      }),
      { stroke: soft, strokeWidth: 1.6, dash: [8, 8], opacity: 0.56 },
    );

    const tri = 66;
    const patches = [
      [
        [x, y],
        [x + tri, y],
        [x, y + tri],
      ],
      [
        [x + width, y],
        [x + width - tri, y],
        [x + width, y + tri],
      ],
      [
        [x, y + height],
        [x + tri, y + height],
        [x, y + height - tri],
      ],
      [
        [x + width, y + height],
        [x + width - tri, y + height],
        [x + width, y + height - tri],
      ],
    ];
    patches.forEach((pts, idx) => {
      drawRoughDrawable(
        ctx,
        generator,
        generator.polygon(pts, {
          seed: seed + 190 + idx * 5,
          roughness: 1.2,
          stroke: gold,
          strokeWidth: 1.8,
          fill: idx % 2 === 0 ? gold : soft,
          fillStyle: 'hachure',
          hachureGap: 8,
          fillWeight: 1.2,
          disableMultiStroke: true,
        }),
        { opacity: 0.65 },
      );
    });
    return;
  }

  if (frame.id === 'washi-tape') {
    const tapeFill = mixHex(gold, colors.cloth, 0.45);
    const tapeSpots = [
      { cx: x + 28, cy: y + 18, rot: -0.62, w: 122, h: 36 },
      { cx: x + width - 28, cy: y + 18, rot: 0.58, w: 122, h: 36 },
      { cx: x + 26, cy: y + height - 18, rot: 0.64, w: 118, h: 36 },
      { cx: x + width - 26, cy: y + height - 18, rot: -0.58, w: 118, h: 36 },
    ];

    tapeSpots.forEach((spot, idx) => {
      ctx.save();
      ctx.translate(spot.cx, spot.cy);
      ctx.rotate(spot.rot);
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = tapeFill;
      ctx.beginPath();
      ctx.moveTo(-spot.w / 2, -spot.h / 2);
      ctx.lineTo(spot.w / 2, -spot.h / 2);
      ctx.lineTo(spot.w / 2 - 6, -spot.h * 0.14);
      ctx.lineTo(spot.w / 2 + 2, spot.h * 0.18);
      ctx.lineTo(spot.w / 2 - 4, spot.h / 2);
      ctx.lineTo(-spot.w / 2 + 4, spot.h / 2);
      ctx.lineTo(-spot.w / 2 - 2, spot.h * 0.12);
      ctx.lineTo(-spot.w / 2 + 6, -spot.h * 0.18);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = thread;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(-spot.w / 2 + 12, 0);
      ctx.lineTo(spot.w / 2 - 12, 0);
      ctx.stroke();

      if (idx % 2 === 0) {
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.moveTo(-spot.w / 2 + 18, -spot.h * 0.26);
        ctx.lineTo(spot.w / 2 - 18, -spot.h * 0.26);
        ctx.stroke();
      }
      ctx.restore();
    });

    drawRoughDrawable(
      ctx,
      generator,
      generator.rectangle(x, y, width, height, {
        seed: seed + 205,
        roughness: 1.0,
        stroke: soft,
        strokeWidth: 1.5,
        disableMultiStroke: true,
      }),
      { stroke: soft, strokeWidth: 1.5, opacity: 0.48 },
    );
    return;
  }

  if (frame.id === 'storybook-arch') {
    const r = Math.min(width / 2, 290);
    const leftX = x;
    const rightX = x + width;
    const archTopY = y;
    const springY = y + r * 0.62;
    const botY = y + height;

    const traceArch = () => {
      ctx.beginPath();
      ctx.moveTo(leftX, botY);
      ctx.lineTo(leftX, springY);
      ctx.quadraticCurveTo(leftX, archTopY, x + width / 2, archTopY);
      ctx.quadraticCurveTo(rightX, archTopY, rightX, springY);
      ctx.lineTo(rightX, botY);
      ctx.closePath();
    };

    ctx.save();
    traceArch();
    ctx.strokeStyle = gold;
    ctx.globalAlpha = 0.78;
    ctx.lineWidth = 2.6;
    ctx.setLineDash([12, 8]);
    ctx.stroke();
    ctx.restore();

    const inset = 16;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(leftX + inset, botY - inset);
    ctx.lineTo(leftX + inset, springY + 6);
    ctx.quadraticCurveTo(leftX + inset, archTopY + inset, x + width / 2, archTopY + inset);
    ctx.quadraticCurveTo(rightX - inset, archTopY + inset, rightX - inset, springY + 6);
    ctx.lineTo(rightX - inset, botY - inset);
    ctx.closePath();
    ctx.strokeStyle = soft;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    drawSpark(ctx, x + 52, y + 52, 11, gold);
    drawSpark(ctx, x + width - 52, y + 52, 11, gold);
    drawSpark(ctx, x + width / 2, y + 40, 8, thread);
    return;
  }

  if (frame.id === 'wax-seal') {
    drawRoughDrawable(
      ctx,
      generator,
      generator.rectangle(x, y, width, height, {
        seed: seed + 221,
        roughness: 1.0,
        stroke: soft,
        strokeWidth: 2.0,
        disableMultiStroke: true,
      }),
      { stroke: soft, strokeWidth: 2.0, opacity: 0.5 },
    );
    drawRoughDrawable(
      ctx,
      generator,
      generator.rectangle(x + 14, y + 14, width - 28, height - 28, {
        seed: seed + 225,
        roughness: 0.85,
        stroke: gold,
        strokeWidth: 1.4,
        disableMultiStroke: true,
      }),
      { stroke: gold, strokeWidth: 1.4, opacity: 0.42 },
    );

    const corner = resolveWaxSealCorner(tagAlign);
    let sx = x + 92;
    let sy = y + height - 66;
    if (corner === 'bottom-right') {
      sx = x + width - 92;
      sy = y + height - 66;
    } else if (corner === 'top-right') {
      sx = x + width - 92;
      sy = y + 78;
    }

    // Organic scalloped wax seal emblem
    ctx.save();
    ctx.shadowColor = colors.clothShadow;
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = gold;
    ctx.beginPath();
    const lobes = 12;
    const baseR = 38;
    for (let i = 0; i <= lobes * 2; i += 1) {
      const a = (i / (lobes * 2)) * Math.PI * 2;
      const rad = baseR + seededNoise(seed + 9, i) * 3.2;
      const px = sx + Math.cos(a) * rad;
      const py = sy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = colors.cloth;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const miniVerts = buildStarVertices(5, 0.43, 0.08, seed + 229, 13, sx, sy);
    drawRoughDrawable(
      ctx,
      generator,
      generator.polygon(miniVerts, {
        seed: seed + 229,
        roughness: 0.9,
        stroke: colors.cloth,
        strokeWidth: 1.8,
        fill: colors.cloth,
        fillStyle: 'solid',
        disableMultiStroke: true,
      }),
      { opacity: 0.85 },
    );
    return;
  }

  // clean-cloth: whisper-quiet corner ticks only
  const tick = 24;
  ctx.save();
  ctx.strokeStyle = soft;
  ctx.globalAlpha = 0.34;
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y + tick);
  ctx.lineTo(x, y);
  ctx.lineTo(x + tick, y);
  ctx.moveTo(x + width - tick, y);
  ctx.lineTo(x + width, y);
  ctx.lineTo(x + width, y + tick);
  ctx.moveTo(x, y + height - tick);
  ctx.lineTo(x, y + height);
  ctx.lineTo(x + tick, y + height);
  ctx.moveTo(x + width - tick, y + height);
  ctx.lineTo(x + width, y + height);
  ctx.lineTo(x + width, y + height - tick);
  ctx.stroke();
  ctx.restore();
}

function drawMainStar(ctx, generator, cx, cy, theme, entry, seed) {
  const { dayShape, colors } = theme;
  const isFav = Boolean(entry?.favourite);
  const customThread = entry?.threadId
    ? resolveThreadColor(theme, entry.threadId)
    : null;
  const styleSpec = isFav ? dayShape.favourite : dayShape.saved;
  const strokeColor =
    customThread ?? (colors[styleSpec.strokeToken] ?? colors.threadGold);
  const fillColor =
    styleSpec.fill !== 'none'
      ? (customThread ?? (colors[styleSpec.fillToken] ?? strokeColor))
      : undefined;
  const jitter = dayShape.jitter ?? 0.14;
  const outerRadius = 48;

  const vertices = buildStarVertices(
    dayShape.points ?? 5,
    dayShape.innerRatio ?? 0.43,
    jitter,
    seed,
    outerRadius,
    cx,
    cy,
  );

  if (isFav) {
    const echoVerts = buildStarVertices(
      dayShape.points ?? 5,
      dayShape.innerRatio ?? 0.43,
      jitter,
      seed + 19,
      outerRadius * 1.24,
      cx,
      cy,
    );
    drawRoughDrawable(
      ctx,
      generator,
      generator.polygon(echoVerts, {
        ...dayShape.rough,
        seed: seed + 19,
        stroke: colors.threadGold,
        strokeWidth: 1.9,
        disableMultiStroke: true,
      }),
      { stroke: colors.threadGold, strokeWidth: 1.9, dash: [7, 7], opacity: 0.72 },
    );

    drawSpark(ctx, cx - 64, cy - 42, 12, colors.threadGold);
    drawSpark(ctx, cx + 62, cy - 38, 9, colors.thread);
    drawSpark(ctx, cx + 64, cy + 36, 10, colors.threadGold);
    drawSpark(ctx, cx - 60, cy + 40, 8, colors.thread);
  }

  drawRoughDrawable(
    ctx,
    generator,
    generator.polygon(vertices, {
      ...dayShape.rough,
      seed,
      stroke: strokeColor,
      strokeWidth: isFav ? 3.2 : 2.8,
      fill: fillColor,
      fillStyle: styleSpec.fillStyle || 'hachure',
      hachureGap: isFav ? 6.5 : 7.5,
      fillWeight: isFav ? 2.1 : 1.85,
    }),
  );

  if (isFav) {
    ctx.save();
    ctx.fillStyle = colors.cloth;
    ctx.strokeStyle = colors.threadGold;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawScrapbookSection(ctx, generator, rect, theme, canvasMedia, sketchData, mediaFrames, seed) {
  const { colors } = theme;
  const visibleGold = ensureVisibleInkColor(colors.threadGold, colors.cloth, 3.4);
  const visibleSoft = ensureVisibleInkColor(colors.threadSoft, colors.cloth, 3.0);

  // Recessed cloth panel
  ctx.save();
  drawRoundedRectPath(ctx, rect.x, rect.y, rect.width, rect.height, 16);
  ctx.fillStyle = mixHex(colors.clothLight, colors.cloth, 0.52);
  ctx.fill();
  ctx.strokeStyle = visibleSoft;
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 7]);
  ctx.stroke();
  ctx.restore();

  // Clipped interior
  ctx.save();
  drawRoundedRectPath(ctx, rect.x + 2, rect.y + 2, rect.width - 4, rect.height - 4, 14);
  ctx.clip();

  // Photos & video frames
  for (const item of canvasMedia) {
    const frameData = mediaFrames?.get(item.id);
    const layout = normalizePhotoLayout(item.meta?.layout);
    const rotationRad = (getPhotoRotationDeg(layout) * Math.PI) / 180;
    const itemSeed = getStarSeed(item.id);
    const cx = rect.x + (layout.canvasX / 100) * rect.width;
    const cy = rect.y + (layout.canvasY / 100) * rect.height;
    const baseW = (layout.canvasWidthPct / 100) * rect.width * layout.scale;
    const ratio =
      frameData && frameData.width > 0 && frameData.height > 0
        ? frameData.height / frameData.width
        : 0.75;
    const maxH = rect.height * 0.8 * layout.scale;
    let drawW = baseW;
    let drawH = drawW * ratio;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH / Math.max(0.25, ratio);
    }

    const pad = 10;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotationRad);

    // Print frame
    ctx.save();
    ctx.shadowColor = colors.clothShadow;
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;
    drawRoundedRectPath(ctx, -drawW / 2 - pad, -drawH / 2 - pad, drawW + pad * 2, drawH + pad * 2, 6);
    ctx.fillStyle = mixHex(colors.clothLight, colors.cloth, 0.2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = visibleSoft;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1.5;
    drawRoundedRectPath(ctx, -drawW / 2 - pad, -drawH / 2 - pad, drawW + pad * 2, drawH + pad * 2, 6);
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (frameData?.image) {
      ctx.save();
      drawRoundedRectPath(ctx, -drawW / 2, -drawH / 2, drawW, drawH, 3);
      ctx.clip();
      drawCoverImage(ctx, frameData.image, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    } else {
      drawRoundedRectPath(ctx, -drawW / 2, -drawH / 2, drawW, drawH, 3);
      ctx.fillStyle = colors.clothShadow;
      ctx.fill();
      ctx.fillStyle = colors.threadSoft;
      ctx.font = `italic 400 22px ${theme.typography.display}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.type === 'video' ? 'Video clip' : 'Photo unavailable', 0, 0);
    }

    if (item.type === 'video') {
      const duration = resolveVoiceDurationLabel(item);
      if (duration) {
        ctx.save();
        drawRoundedRectPath(ctx, -drawW / 2 + 10, drawH / 2 - 36, 72, 26, 13);
        ctx.fillStyle = colors.cloth;
        ctx.globalAlpha = 0.82;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = colors.thread;
        ctx.font = `500 16px ${theme.typography.ui}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(duration, -drawW / 2 + 46, drawH / 2 - 22);
        ctx.restore();
      }
      // Small translucent play badge
      ctx.save();
      ctx.fillStyle = colors.cloth;
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.arc(drawW / 2 - 24, drawH / 2 - 24, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = colors.thread;
      ctx.beginPath();
      ctx.moveTo(drawW / 2 - 28, drawH / 2 - 31);
      ctx.lineTo(drawW / 2 - 17, drawH / 2 - 24);
      ctx.lineTo(drawW / 2 - 28, drawH / 2 - 17);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    drawCornerTack(ctx, generator, -drawW / 2 - pad + 4, -drawH / 2 - pad + 4, itemSeed, visibleGold, 20);
    drawCornerTack(ctx, generator, drawW / 2 + pad - 4, drawH / 2 + pad - 4, itemSeed + 13, visibleSoft, 20);
    ctx.restore();
  }

  // Freehand strokes and stickers scaled identically to ScrapbookCanvasView (360×270)
  const scaleX = rect.width / 360;
  const scaleY = rect.height / 270;
  ctx.save();
  ctx.translate(rect.x, rect.y);
  ctx.scale(scaleX, scaleY);

  for (const stroke of sketchData?.strokes ?? []) {
    const color = resolveScrapbookColor(stroke.color, colors, {
      backgroundHex: colors.cloth,
      minContrast: 3.4,
    });
    const pts = stroke.points.map(([px, py]) => [(px / 100) * 360, (py / 100) * 270]);
    if (pts.length === 1) {
      ctx.save();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(pts[0][0], pts[0][1], Math.max(1.5, stroke.width * 0.72), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      continue;
    }
    drawRoughDrawable(
      ctx,
      generator,
      generator.curve(pts, {
        seed: getStarSeed(stroke.id),
        roughness: 1.0,
        bowing: 0.7,
        stroke: color,
        strokeWidth: stroke.width,
        disableMultiStroke: true,
      }),
      { stroke: color, strokeWidth: stroke.width },
    );
  }

  for (const sticker of sketchData?.stickers ?? []) {
    const px = (sticker.x / 100) * 360;
    const py = (sticker.y / 100) * 270;
    const built = buildStickerRoughPaths(generator, sticker.kind, {
      size: 32 * sticker.scale,
      color: resolveScrapbookColor(sticker.color, colors, {
        backgroundHex: colors.cloth,
        minContrast: 3.4,
      }),
      accentColor: visibleGold,
      seed: getStarSeed(sticker.id),
    });

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate((sticker.tiltDeg * Math.PI) / 180);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const info of built.paths) {
      const p = new Path2D(info.d);
      if (info.fill && info.fill !== 'none') {
        ctx.fillStyle = info.fill;
        ctx.fill(p);
      }
      ctx.strokeStyle = info.stroke;
      ctx.lineWidth = info.strokeWidth;
      ctx.stroke(p);
    }
    for (const dot of built.dots) {
      ctx.fillStyle = dot.fill;
      ctx.beginPath();
      ctx.arc(dot.cx, dot.cy, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
  ctx.restore();

  // Outer frame corner tacks
  drawCornerTack(ctx, generator, rect.x, rect.y, seed + 31, visibleGold, 28);
  drawCornerTack(ctx, generator, rect.x + rect.width, rect.y + rect.height, seed + 47, visibleSoft, 28);
}

function drawStandalonePhoto(ctx, generator, rect, item, frameData, theme) {
  const { colors } = theme;
  const visibleGold = ensureVisibleInkColor(colors.threadGold, colors.cloth, 3.4);
  const visibleSoft = ensureVisibleInkColor(colors.threadSoft, colors.cloth, 3.0);
  const layout = normalizePhotoLayout(item.meta?.layout);
  const rotRad = ((layout.tiltDeg + layout.angleDeg + layout.turnDeg) * Math.PI) / 180;
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const pad = 12;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.abs(rotRad) > 0.25 ? 0 : rotRad);

  ctx.save();
  ctx.shadowColor = colors.clothShadow;
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 10;
  drawRoundedRectPath(ctx, -rect.width / 2 - pad, -rect.height / 2 - pad, rect.width + pad * 2, rect.height + pad * 2, 8);
  ctx.fillStyle = mixHex(colors.clothLight, colors.cloth, 0.2);
  ctx.fill();
  ctx.restore();

  if (frameData?.image) {
    ctx.save();
    drawRoundedRectPath(ctx, -rect.width / 2, -rect.height / 2, rect.width, rect.height, 4);
    ctx.clip();
    drawCoverImage(ctx, frameData.image, -rect.width / 2, -rect.height / 2, rect.width, rect.height);
    ctx.restore();
  } else {
    drawRoundedRectPath(ctx, -rect.width / 2, -rect.height / 2, rect.width, rect.height, 4);
    ctx.fillStyle = colors.clothShadow;
    ctx.fill();
    ctx.fillStyle = colors.threadSoft;
    ctx.font = `italic 400 24px ${theme.typography.display}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Photo unavailable', 0, 0);
  }

  const itemSeed = getStarSeed(item.id);
  drawCornerTack(ctx, generator, -rect.width / 2 - pad + 4, -rect.height / 2 - pad + 4, itemSeed, visibleGold, 24);
  drawCornerTack(ctx, generator, rect.width / 2 + pad - 4, rect.height / 2 + pad - 4, itemSeed + 9, visibleSoft, 24);
  ctx.restore();
}

function drawVoiceNotePill(ctx, rect, item, theme) {
  const { colors } = theme;
  const soft = ensureVisibleInkColor(colors.threadSoft, colors.cloth, 2.8);
  const gold = ensureVisibleInkColor(colors.threadGold, colors.cloth, 3.0);

  ctx.save();
  drawRoundedRectPath(ctx, rect.x, rect.y, rect.width, rect.height, rect.height / 2);
  ctx.fillStyle = mixHex(colors.clothLight, colors.cloth, 0.26);
  ctx.fill();
  ctx.strokeStyle = soft;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 6]);
  ctx.stroke();
  ctx.restore();

  // Mini stitched waveform bars
  const waveSeed = getStarSeed(item.id || 'voice');
  const startX = rect.x + 36;
  const midY = rect.y + rect.height / 2;
  ctx.save();
  ctx.strokeStyle = gold;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 12; i += 1) {
    const h = 10 + Math.abs(seededNoise(waveSeed, i * 3)) * 22;
    const bx = startX + i * 9;
    ctx.beginPath();
    ctx.moveTo(bx, midY - h / 2);
    ctx.lineTo(bx, midY + h / 2);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.fillStyle = colors.thread;
  ctx.font = `500 24px ${theme.typography.ui}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Voice note', startX + 126, midY);

  const duration = resolveVoiceDurationLabel(item);
  if (duration) {
    ctx.fillStyle = colors.threadSoft;
    ctx.font = `italic 400 24px ${theme.typography.display}`;
    ctx.textAlign = 'right';
    ctx.fillText(duration, rect.x + rect.width - 34, midY);
  }
  ctx.restore();
}

function drawYoinuiTag(ctx, generator, placement, theme, seed) {
  const { colors } = theme;
  const gold = ensureVisibleInkColor(colors.threadGold, colors.cloth, 3.0);
  const soft = ensureVisibleInkColor(colors.threadSoft, colors.cloth, 2.8);

  const starCx = placement.box.left + 26;
  const starCy = placement.y;
  const centerX = (placement.box.left + placement.box.right) / 2;
  const centerY = placement.y;

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate((placement.tiltDeg * Math.PI) / 180);
  ctx.translate(-centerX, -centerY);

  const verts = buildStarVertices(5, 0.43, 0.11, seed + 503, 14, starCx, starCy);
  drawRoughDrawable(
    ctx,
    generator,
    generator.polygon(verts, {
      seed: seed + 503,
      roughness: 1.3,
      stroke: gold,
      strokeWidth: 2.0,
      fill: gold,
      fillStyle: 'hachure',
      hachureGap: 4.5,
      fillWeight: 1.0,
      disableMultiStroke: true,
    }),
    { opacity: 0.9 },
  );

  ctx.fillStyle = soft;
  ctx.globalAlpha = 0.92;
  ctx.font = `400 44px ${theme.typography.hand}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('yoinui', starCx + 24, starCy + 2);

  ctx.restore();
}

/**
 * Renders an entire Yoinui star memory onto a `<canvas>` using the exact same
 * drawing pipeline for both the live frame preview and final PNG export.
 */
export function renderStarToCanvas(
  canvas,
  {
    dateKey,
    entry,
    media = [],
    theme,
    frameId = DEFAULT_FRAME_ID,
    tagAlign = 'right',
    authorLabel = null,
    friendSketch = null,
    assets = null,
  },
) {
  if (!canvas || !theme) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const parts = formatDateKeyParts(dateKey);
  const seed = entry?.seed ?? getStarSeed(dateKey);
  const stitchedTimeLabel = entry
    ? formatStitchTime(entry.stitchedTime, entry.createdAt ?? entry.updatedAt)
    : null;

  const { canvasMedia, standalonePhotos, voiceNotes } = splitMedia(media);
  const sketchData = assets?.sketchData ?? {
    strokes: normalizeScrapbookStrokes(friendSketch?.strokes),
    stickers: normalizeScrapbookStickers(friendSketch?.stickers),
  };
  const hasSketchContent =
    sketchData.strokes.length > 0 || sketchData.stickers.length > 0;
  const hasScrapbook = hasSketchContent || canvasMedia.length > 0;

  const preLayout = computeStarCardLayout({ frameId, cardWidth: CARD_WIDTH });
  const textMaxWidth = Math.min(preLayout.contentWidth - 16, 820);
  const bodyFont = `400 36px ${theme.typography.display}`;
  ctx.font = bodyFont;
  const rawText = typeof entry?.text === 'string' ? entry.text.trim() : '';
  const wrappedLines = rawText
    ? wrapTextLines(rawText, textMaxWidth, (str) => ctx.measureText(str).width)
    : [];

  const standalonePhotoHeights = standalonePhotos.map((item) => {
    const fd = assets?.mediaFrames?.get(item.id);
    const ratio =
      fd && fd.width > 0 && fd.height > 0
        ? fd.height / fd.width
        : 0.72;
    const photoW = Math.min(preLayout.contentWidth - 36, 700);
    return Math.round(Math.max(240, Math.min(680, photoW * ratio)));
  });

  const layout = computeStarCardLayout({
    frameId,
    textLineCount: wrappedLines.length,
    hasAuthorBadge: Boolean(authorLabel),
    hasScrapbook,
    standalonePhotoHeights,
    voiceNotesCount: voiceNotes.length,
    cardWidth: CARD_WIDTH,
  });

  canvas.width = layout.cardWidth;
  canvas.height = layout.totalHeight;

  const generator = rough.canvas(canvas).generator;

  // 1. Cloth background + weave
  drawClothBackground(ctx, canvas.width, canvas.height, theme, assets?.weaveImage);

  // 2. Frame backdrop layer
  drawFrameBackLayer(ctx, layout, theme, seed);

  // 3. Optional author pill (for friend stars)
  if (authorLabel && layout.authorBadgeY !== null) {
    ctx.save();
    ctx.font = `500 24px ${theme.typography.ui}`;
    const labelW = ctx.measureText(authorLabel).width;
    const pillW = Math.min(layout.contentWidth, labelW + 48);
    const pillH = 46;
    const px = layout.contentX + layout.contentWidth / 2 - pillW / 2;
    const py = layout.authorBadgeY - pillH / 2;
    drawRoundedRectPath(ctx, px, py, pillW, pillH, pillH / 2);
    ctx.fillStyle = theme.colors.clothLight;
    ctx.fill();
    ctx.strokeStyle = theme.colors.threadGold;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    ctx.fillStyle = theme.colors.threadGold;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(authorLabel, px + pillW / 2, layout.authorBadgeY + 1);
    ctx.restore();
  }

  // 4. Handwritten date header, Rough.js underline, year + stitch time
  const headerTiltRad = ((theme.craft?.headerTiltDeg ?? -1.8) * Math.PI) / 180;
  ctx.save();
  ctx.translate(layout.contentX + 4, layout.headerY);
  ctx.rotate(headerTiltRad);

  ctx.fillStyle = theme.colors.thread;
  ctx.font = `400 78px ${theme.typography.hand}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const titleWidth = ctx.measureText(parts.displayDate).width;
  ctx.fillText(parts.displayDate, 0, 0);

  const underlineSpec = theme.craft?.underline ?? {};
  const underlineColor =
    theme.colors[underlineSpec.strokeToken] ?? theme.colors.threadGold;
  const uWidth = Math.min(layout.contentWidth - 16, Math.max(240, titleWidth * 0.96));
  const uDash =
    typeof underlineSpec.dashArray === 'string'
      ? underlineSpec.dashArray
          .split(/\s+/)
          .map((n) => Number(n) * 2)
          .filter((n) => Number.isFinite(n) && n > 0)
      : [12, 8];

  drawRoughDrawable(
    ctx,
    generator,
    generator.curve(
      [
        [4, 18],
        [uWidth * 0.34, 14],
        [uWidth * 0.68, 22],
        [uWidth - 4, 16],
      ],
      {
        seed: seed + 7,
        roughness: underlineSpec.roughness ?? 2.0,
        bowing: underlineSpec.bowing ?? 1.5,
        stroke: underlineColor,
        strokeWidth: 2.6,
      },
    ),
    { stroke: underlineColor, strokeWidth: 2.6, dash: uDash, opacity: 0.9 },
  );

  ctx.fillStyle = theme.colors.threadSoft;
  ctx.font = `italic 400 30px ${theme.typography.display}`;
  const metaLine = stitchedTimeLabel
    ? `${parts.year}  ·  stitched at ${stitchedTimeLabel}`
    : `${parts.year}`;
  ctx.fillText(metaLine, 6, 58);
  ctx.restore();

  // 5. Main stitched star
  drawMainStar(ctx, generator, canvas.width / 2, layout.starCenterY, theme, entry, seed);

  // 6. Memory prose
  if (wrappedLines.length > 0 && layout.textStartY !== null) {
    ctx.save();
    ctx.fillStyle = theme.colors.thread;
    ctx.font = bodyFont;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const textX = layout.contentX + Math.round((layout.contentWidth - textMaxWidth) / 2);
    wrappedLines.forEach((line, idx) => {
      if (!line) return;
      ctx.fillText(line, textX, layout.textStartY + idx * layout.textLineHeight);
    });
    ctx.restore();
  }

  // 7. Unified scrapbook panel
  if (layout.scrapbookRect) {
    drawScrapbookSection(
      ctx,
      generator,
      layout.scrapbookRect,
      theme,
      canvasMedia,
      sketchData,
      assets?.mediaFrames,
      seed,
    );
  }

  // 8. Legacy standalone photos
  layout.standalonePhotoRects.forEach((rect, idx) => {
    const item = standalonePhotos[idx];
    if (!item) return;
    drawStandalonePhoto(
      ctx,
      generator,
      rect,
      item,
      assets?.mediaFrames?.get(item.id),
      theme,
    );
  });

  // 9. Voice note keepsake pills
  layout.voiceRects.forEach((rect, idx) => {
    const item = voiceNotes[idx];
    if (!item) return;
    drawVoiceNotePill(ctx, rect, item, theme);
  });

  // 10. Frame foreground accents & borders
  drawFrameForegroundLayer(ctx, generator, layout, theme, seed, tagAlign);

  // 11. Safe non-overlapping bottom yoinui + stitched star tag
  const tagPlacement = computeTagPlacement({ frameId, tagAlign, layout });
  drawYoinuiTag(ctx, generator, tagPlacement, theme, seed);

  return { width: canvas.width, height: canvas.height, layout, tagPlacement };
}

export function exportCanvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    if (!canvas || typeof canvas.toBlob !== 'function') {
      reject(new Error('Image export is not supported in this browser.'));
      return;
    }
    try {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error('Could not create the PNG image.'));
          }
        },
        'image/png',
      );
    } catch {
      reject(new Error('Could not export this star as an image.'));
    }
  });
}
