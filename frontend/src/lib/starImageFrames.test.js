import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildStarImageFilename,
  CARD_WIDTH,
  computeStarCardLayout,
  computeTagPlacement,
  DEFAULT_FRAME_ID,
  getFrameById,
  getNextTagAlign,
  pickRandomTagAlign,
  resolveWaxSealCorner,
  STAR_IMAGE_FRAMES,
  TAG_ALIGNMENTS,
  wrapTextLines,
} from './starImageFrames.js';

test('STAR_IMAGE_FRAMES has exactly 10 unique handcrafted frames', () => {
  assert.equal(STAR_IMAGE_FRAMES.length, 10);
  const ids = new Set(STAR_IMAGE_FRAMES.map((frame) => frame.id));
  assert.equal(ids.size, 10);

  for (const frame of STAR_IMAGE_FRAMES) {
    assert.ok(frame.name.trim().length > 0);
    assert.ok(frame.description.trim().length > 0);
    assert.ok(frame.footerHeight >= 96);
    assert.ok(frame.outerPad > 0 && frame.innerPad > 0);
  }
});

test('getFrameById falls back safely to default frame', () => {
  assert.equal(getFrameById('postage-stamp').id, 'postage-stamp');
  assert.equal(getFrameById('unknown-frame').id, DEFAULT_FRAME_ID);
  assert.equal(getFrameById(null).id, DEFAULT_FRAME_ID);
  assert.equal(getFrameById(undefined).id, DEFAULT_FRAME_ID);
});

test('pickRandomTagAlign and getNextTagAlign cover left, center, and right', () => {
  assert.equal(pickRandomTagAlign(() => 0.01), 'left');
  assert.equal(pickRandomTagAlign(() => 0.5), 'center');
  assert.equal(pickRandomTagAlign(() => 0.99), 'right');
  assert.equal(pickRandomTagAlign(() => 1.5), 'right');

  assert.equal(getNextTagAlign('left'), 'center');
  assert.equal(getNextTagAlign('center'), 'right');
  assert.equal(getNextTagAlign('right'), 'left');
  assert.equal(getNextTagAlign('invalid'), 'left');
});

test('resolveWaxSealCorner always stays away from the yoinui tag', () => {
  assert.equal(resolveWaxSealCorner('right'), 'bottom-left');
  assert.equal(resolveWaxSealCorner('left'), 'bottom-right');
  assert.equal(resolveWaxSealCorner('center'), 'top-right');
});

test('wrapTextLines preserves paragraphs, wraps prose, and breaks long tokens', () => {
  const charMeasure = (s) => s.length * 10;
  const lines = wrapTextLines(
    'Warm tea by the window\n\nSupercalifragilisticexpialidocious',
    120,
    charMeasure,
  );
  assert.ok(lines.includes(''));
  assert.equal(lines[0], 'Warm tea by');
  assert.equal(lines[1], 'the window');
  for (const line of lines) {
    assert.ok(charMeasure(line) <= 120, `Line too wide: ${line}`);
  }
});

test('all 10 frames × 3 tag alignments × 3 content profiles keep tag non-overlapping', () => {
  const profiles = [
    {
      name: 'short note',
      textLineCount: 1,
      hasAuthorBadge: false,
      hasScrapbook: false,
      standalonePhotoHeights: [],
      voiceNotesCount: 0,
    },
    {
      name: 'long note + scrapbook + voice',
      textLineCount: 18,
      hasAuthorBadge: true,
      hasScrapbook: true,
      standalonePhotoHeights: [],
      voiceNotesCount: 2,
    },
    {
      name: 'empty text + scrapbook + legacy photo',
      textLineCount: 0,
      hasAuthorBadge: false,
      hasScrapbook: true,
      standalonePhotoHeights: [520],
      voiceNotesCount: 1,
    },
  ];

  for (const frame of STAR_IMAGE_FRAMES) {
    for (const align of TAG_ALIGNMENTS) {
      for (const profile of profiles) {
        const layout = computeStarCardLayout({
          frameId: frame.id,
          ...profile,
          cardWidth: CARD_WIDTH,
        });
        const tag = computeTagPlacement({
          frameId: frame.id,
          tagAlign: align,
          layout,
        });

        assert.ok(
          layout.footerBandTopY >= layout.contentBottomY + 24,
          `${frame.id} / ${profile.name}: footer band too close to content`,
        );
        assert.ok(
          tag.box.top >= layout.contentBottomY,
          `${frame.id} / ${align} / ${profile.name}: tag overlaps content`,
        );
        assert.ok(
          tag.box.bottom <= layout.totalHeight,
          `${frame.id} / ${align} / ${profile.name}: tag clips bottom`,
        );
        assert.ok(
          tag.box.left >= 0 && tag.box.right <= layout.cardWidth,
          `${frame.id} / ${align} / ${profile.name}: tag clips horizontally`,
        );
      }
    }
  }
});

test('buildStarImageFilename produces clean PNG filenames', () => {
  assert.equal(
    buildStarImageFilename('2026-11-05', 'polaroid-keepsake'),
    'yoinui-2026-11-05-polaroid-keepsake.png',
  );
  assert.equal(
    buildStarImageFilename('2026/11/05', 'does-not-exist'),
    `yoinui-2026-11-05-${DEFAULT_FRAME_ID}.png`,
  );
});
