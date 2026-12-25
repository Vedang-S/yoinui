export const CARD_WIDTH = 1080;
export const DEFAULT_FRAME_ID = 'stitched-linen';
export const TAG_ALIGNMENTS = ['left', 'center', 'right'];

export const STAR_IMAGE_FRAMES = [
  {
    id: 'stitched-linen',
    name: 'Stitched Linen',
    description: 'Running-stitch border with corner cross-tacks.',
    outerPad: 58,
    innerPad: 62,
    topExtraPad: 18,
    bottomExtraPad: 16,
    footerHeight: 104,
    innerWindow: false,
  },
  {
    id: 'postage-stamp',
    name: 'Postage Stamp',
    description: 'Scalloped stamp edge with a postmark ring.',
    outerPad: 66,
    innerPad: 58,
    topExtraPad: 28,
    bottomExtraPad: 18,
    footerHeight: 104,
    innerWindow: true,
  },
  {
    id: 'polaroid-keepsake',
    name: 'Polaroid Keepsake',
    description: 'Thick paper-cloth mat with a wide bottom chin.',
    outerPad: 52,
    innerPad: 56,
    topExtraPad: 24,
    bottomExtraPad: 28,
    footerHeight: 152,
    innerWindow: true,
  },
  {
    id: 'constellation-map',
    name: 'Star Chart',
    description: 'Celestial corner brackets and coordinate ticks.',
    outerPad: 56,
    innerPad: 64,
    topExtraPad: 22,
    bottomExtraPad: 16,
    footerHeight: 104,
    innerWindow: false,
  },
  {
    id: 'pressed-herbarium',
    name: 'Pressed Herbarium',
    description: 'Specimen double rule with corner botanical sprigs.',
    outerPad: 58,
    innerPad: 66,
    topExtraPad: 24,
    bottomExtraPad: 22,
    footerHeight: 108,
    innerWindow: false,
  },
  {
    id: 'quilt-patchwork',
    name: 'Quilt Patchwork',
    description: 'Double running-stitch border with patchwork corners.',
    outerPad: 54,
    innerPad: 68,
    topExtraPad: 24,
    bottomExtraPad: 20,
    footerHeight: 104,
    innerWindow: false,
  },
  {
    id: 'washi-tape',
    name: 'Washi Tape Card',
    description: 'Inset card held at the corners with cloth tape.',
    outerPad: 68,
    innerPad: 56,
    topExtraPad: 28,
    bottomExtraPad: 22,
    footerHeight: 104,
    innerWindow: true,
  },
  {
    id: 'storybook-arch',
    name: 'Storybook Arch',
    description: 'Curved stitched arch framing the star above.',
    outerPad: 58,
    innerPad: 64,
    topExtraPad: 82,
    bottomExtraPad: 18,
    footerHeight: 104,
    innerWindow: false,
  },
  {
    id: 'wax-seal',
    name: 'Wax Seal Letter',
    description: 'Folded stationery lines and a stamped seal.',
    outerPad: 60,
    innerPad: 64,
    topExtraPad: 24,
    bottomExtraPad: 28,
    footerHeight: 118,
    innerWindow: true,
  },
  {
    id: 'clean-cloth',
    name: 'Open Cloth',
    description: 'Borderless weave with quiet corner ticks.',
    outerPad: 50,
    innerPad: 56,
    topExtraPad: 16,
    bottomExtraPad: 16,
    footerHeight: 98,
    innerWindow: false,
  },
];

const FRAME_MAP = new Map(STAR_IMAGE_FRAMES.map((frame) => [frame.id, frame]));

export function getFrameById(frameId) {
  if (typeof frameId === 'string' && FRAME_MAP.has(frameId)) {
    return FRAME_MAP.get(frameId);
  }
  return FRAME_MAP.get(DEFAULT_FRAME_ID);
}

export function pickRandomTagAlign(rng = Math.random) {
  const value = typeof rng === 'function' ? rng() : Math.random();
  const safe = Number.isFinite(value) ? Math.max(0, Math.min(0.999999, value)) : 0.5;
  const idx = Math.floor(safe * TAG_ALIGNMENTS.length);
  return TAG_ALIGNMENTS[idx];
}

export function getNextTagAlign(current) {
  const idx = TAG_ALIGNMENTS.indexOf(current);
  if (idx === -1) return TAG_ALIGNMENTS[0];
  return TAG_ALIGNMENTS[(idx + 1) % TAG_ALIGNMENTS.length];
}

export function resolveWaxSealCorner(tagAlign) {
  if (tagAlign === 'right') return 'bottom-left';
  if (tagAlign === 'left') return 'bottom-right';
  return 'top-right';
}

function breakLongToken(token, maxWidth, measureTextFn) {
  if (!token) return [''];
  if (measureTextFn(token) <= maxWidth) return [token];

  const chunks = [];
  let current = '';
  for (const ch of token) {
    const candidate = current + ch;
    if (current.length > 0 && measureTextFn(candidate) > maxWidth) {
      chunks.push(current);
      current = ch;
    } else {
      current = candidate;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function wrapTextLines(text, maxWidth, measureTextFn) {
  if (typeof text !== 'string' || text.length === 0) return [];
  const safeWidth = Math.max(40, Number.isFinite(maxWidth) ? maxWidth : 400);
  const measure =
    typeof measureTextFn === 'function'
      ? measureTextFn
      : (str) => str.length * 16;

  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const lines = [];

  for (const paragraph of paragraphs) {
    if (paragraph.trim().length === 0) {
      lines.push('');
      continue;
    }

    const words = paragraph.split(/\s+/).filter(Boolean);
    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (measure(candidate) <= safeWidth) {
        currentLine = candidate;
        continue;
      }

      if (currentLine) {
        lines.push(currentLine);
      }

      if (measure(word) <= safeWidth) {
        currentLine = word;
      } else {
        const parts = breakLongToken(word, safeWidth, measure);
        for (let i = 0; i < parts.length - 1; i += 1) {
          lines.push(parts[i]);
        }
        currentLine = parts[parts.length - 1] ?? '';
      }
    }

    if (currentLine) {
      lines.push(currentLine);
    }
  }

  return lines;
}

export function computeStarCardLayout({
  frameId = DEFAULT_FRAME_ID,
  textLineCount = 0,
  hasAuthorBadge = false,
  hasScrapbook = false,
  standalonePhotoHeights = [],
  voiceNotesCount = 0,
  cardWidth = CARD_WIDTH,
} = {}) {
  const frame = getFrameById(frameId);
  const outer = frame.outerPad;
  const inner = frame.innerPad;
  const frameRect = {
    x: outer,
    y: outer,
    width: cardWidth - outer * 2,
    height: 0, // populated once totalHeight is resolved
  };

  const contentX = frameRect.x + inner;
  const contentWidth = Math.max(240, frameRect.width - inner * 2);

  let cursorY = frameRect.y + inner + frame.topExtraPad;

  let authorBadgeY = null;
  if (hasAuthorBadge) {
    authorBadgeY = cursorY + 24;
    cursorY += 76;
  }

  const headerY = cursorY + 62;
  const underlineY = headerY + 22;
  const yearY = underlineY + 52;
  cursorY = yearY + 34;

  const starCenterY = cursorY + 78;
  cursorY = starCenterY + 86;

  const textLineHeight = 58;
  let textStartY = null;
  if (textLineCount > 0) {
    cursorY += 20;
    textStartY = cursorY + 40;
    cursorY += textLineCount * textLineHeight + 24;
  }

  let scrapbookRect = null;
  if (hasScrapbook) {
    cursorY += textLineCount > 0 ? 18 : 24;
    const sbWidth = Math.min(contentWidth, 780);
    const sbHeight = Math.round(sbWidth * 0.75);
    scrapbookRect = {
      x: contentX + Math.round((contentWidth - sbWidth) / 2),
      y: cursorY,
      width: sbWidth,
      height: sbHeight,
    };
    cursorY += sbHeight + 34;
  }

  const standalonePhotoRects = [];
  if (Array.isArray(standalonePhotoHeights) && standalonePhotoHeights.length > 0) {
    for (const rawHeight of standalonePhotoHeights) {
      const photoW = Math.min(contentWidth - 36, 700);
      const photoH = Math.max(220, Math.min(720, Math.round(Number(rawHeight) || 460)));
      cursorY += 20;
      standalonePhotoRects.push({
        x: contentX + Math.round((contentWidth - photoW) / 2),
        y: cursorY,
        width: photoW,
        height: photoH,
      });
      cursorY += photoH + 34;
    }
  }

  const voiceRects = [];
  const safeVoices = Math.max(0, Math.floor(Number(voiceNotesCount) || 0));
  if (safeVoices > 0) {
    cursorY += 12;
    const pillHeight = 84;
    const pillWidth = Math.min(contentWidth, 640);
    for (let i = 0; i < safeVoices; i += 1) {
      voiceRects.push({
        x: contentX + Math.round((contentWidth - pillWidth) / 2),
        y: cursorY,
        width: pillWidth,
        height: pillHeight,
      });
      cursorY += pillHeight + 20;
    }
    cursorY += 8;
  }

  const contentBottomY = cursorY;
  const contentFooterGap = Math.max(40, frame.bottomExtraPad + 24);
  const minTotalHeight = 1220;

  let footerBandTopY = contentBottomY + contentFooterGap;
  let footerBandBottomY = footerBandTopY + frame.footerHeight;
  let totalHeight = footerBandBottomY + outer;

  if (totalHeight < minTotalHeight) {
    totalHeight = minTotalHeight;
    footerBandBottomY = totalHeight - outer;
    footerBandTopY = footerBandBottomY - frame.footerHeight;
  }

  frameRect.height = totalHeight - outer * 2;

  return {
    cardWidth,
    totalHeight,
    frame,
    frameRect,
    contentX,
    contentWidth,
    authorBadgeY,
    headerY,
    underlineY,
    yearY,
    starCenterY,
    textStartY,
    textLineHeight,
    scrapbookRect,
    standalonePhotoRects,
    voiceRects,
    contentBottomY,
    footerBandTopY,
    footerBandBottomY,
  };
}

export function computeTagPlacement({
  frameId = DEFAULT_FRAME_ID,
  tagAlign = 'right',
  layout,
}) {
  const frame = getFrameById(frameId);
  const resolvedLayout = layout ?? computeStarCardLayout({ frameId });
  const align = TAG_ALIGNMENTS.includes(tagAlign) ? tagAlign : 'right';

  const tagWidth = 176;
  const tagHeight = 46;
  const insetX = Math.max(46, frame.innerPad - 6);

  let x;
  if (align === 'left') {
    x = resolvedLayout.frameRect.x + insetX;
  } else if (align === 'center') {
    x = resolvedLayout.cardWidth / 2 - tagWidth / 2;
  } else {
    x = resolvedLayout.frameRect.x + resolvedLayout.frameRect.width - insetX - tagWidth;
  }

  const bandMidY =
    (resolvedLayout.footerBandTopY + resolvedLayout.footerBandBottomY) / 2;
  const clampedBandCenterY =
    frame.id === 'polaroid-keepsake' ? bandMidY + 6 : bandMidY;
  const minTop = resolvedLayout.footerBandTopY + 10;
  const maxTop = resolvedLayout.footerBandBottomY - tagHeight - 10;
  const top = Math.max(minTop, Math.min(maxTop, clampedBandCenterY - tagHeight / 2));

  const tiltDeg = align === 'left' ? -1.4 : align === 'right' ? 1.3 : -0.6;

  return {
    align,
    x: Math.round(x),
    y: Math.round(top + tagHeight / 2),
    tiltDeg,
    box: {
      left: Math.round(x),
      right: Math.round(x + tagWidth),
      top: Math.round(top),
      bottom: Math.round(top + tagHeight),
    },
  };
}

export function buildStarImageFilename(dateKey, frameId = DEFAULT_FRAME_ID) {
  const safeDate = String(dateKey || 'star')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-');
  const safeFrame = getFrameById(frameId).id;
  return `yoinui-${safeDate}-${safeFrame}.png`;
}
