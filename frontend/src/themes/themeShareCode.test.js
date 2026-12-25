import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCustomThemeObject } from './customThemeBuilder.js';
import {
  CLOTH_CODE_PREFIX,
  decodeThemeShareCode,
  encodeThemeShareCode,
} from './themeShareCode.js';

function utf8ToBase64Url(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function encodePlainCode(payload) {
  return `${CLOTH_CODE_PREFIX}p:${utf8ToBase64Url(JSON.stringify(payload))}`;
}

test('round-trips a built-in decoration custom cloth code', async () => {
  const source = buildCustomThemeObject({
    id: 'custom-orig-1',
    name: 'Cedar Dusk',
    cloth: '#1d2b25',
    thread: '#efe9dc',
    accent: '#d6a46c',
    actionFill: '#d6a46c',
    decorationMode: 'builtin',
    ambientKind: 'pressed-botanicals',
    ambientMotion: 'fireflies',
  });

  const { code, droppedPhoto } = await encodeThemeShareCode(source);
  assert.equal(droppedPhoto, false);
  assert.ok(code.startsWith(CLOTH_CODE_PREFIX));

  const decoded = await decodeThemeShareCode(code);
  assert.notEqual(decoded.theme.id, source.id);
  assert.equal(decoded.theme.name, 'Cedar Dusk');
  assert.equal(decoded.theme.colors.cloth, '#1d2b25');
  assert.equal(decoded.theme.colors.thread, '#efe9dc');
  assert.equal(decoded.theme.colors.threadGold, '#d6a46c');
  assert.equal(decoded.theme.customMeta.decorationMode, 'builtin');
  assert.equal(decoded.theme.customMeta.builtInAmbientKind, 'pressed-botanicals');
  assert.equal(decoded.theme.customMeta.ambientMotion, 'fireflies');
});

test('round-trips custom-canvas strokes and stickers', async () => {
  const source = buildCustomThemeObject({
    id: 'custom-orig-2',
    name: 'Notebook Sky',
    cloth: '#202634',
    thread: '#f2ece1',
    accent: '#e2bd72',
    actionFill: '#e2bd72',
    decorationMode: 'custom',
    ambientKind: 'custom-canvas',
    ambientMotion: 'glimmer-motes',
    customStrokes: [
      {
        id: 'stroke-1',
        color: 'threadGold',
        width: 2.2,
        points: [
          [12.34, 24.56],
          [32.12, 40.98],
          [55.67, 19.01],
        ],
      },
    ],
    customStickers: [
      {
        id: 'sticker-1',
        kind: 'star',
        x: 68.4,
        y: 31.2,
        scale: 1.25,
        tiltDeg: -12,
        color: 'thread',
      },
    ],
  });

  const { code, droppedPhoto } = await encodeThemeShareCode(source);
  assert.equal(droppedPhoto, false);

  const decoded = await decodeThemeShareCode(code);
  assert.equal(decoded.theme.customMeta.decorationMode, 'custom');
  assert.equal(decoded.theme.customMeta.ambientKind, 'custom-canvas');
  assert.equal(decoded.theme.customMeta.ambientMotion, 'glimmer-motes');
  assert.equal(decoded.theme.customMeta.customStrokes.length, 1);
  assert.equal(decoded.theme.customMeta.customStrokes[0].points.length, 3);
  assert.equal(decoded.theme.customMeta.customStickers.length, 1);
  assert.equal(decoded.theme.customMeta.customStickers[0].kind, 'star');
  assert.equal(decoded.theme.customMeta.customStickers[0].x, 68.4);
});

test('flags droppedPhoto and omits embedded photo data URLs', async () => {
  const fakeDataUrl = 'data:image/jpeg;base64,AAAASECRETPHOTOCHUNKZZZZ';
  const source = buildCustomThemeObject({
    name: 'Window Photo',
    cloth: '#1a212c',
    thread: '#ece7da',
    accent: '#c9a66b',
    decorationMode: 'builtin',
    ambientKind: 'stitched-night-sky',
    backgroundImageDataUrl: fakeDataUrl,
  });

  const { code, droppedPhoto } = await encodeThemeShareCode(source);
  assert.equal(droppedPhoto, true);
  assert.equal(code.includes('SECRETPHOTOCHUNK'), false);

  const decoded = await decodeThemeShareCode(code);
  assert.equal(decoded.theme.customMeta.backgroundImageDataUrl, null);
});

test('tolerates whitespace and newlines when pasting a cloth code', async () => {
  const source = buildCustomThemeObject({
    name: 'Wrapped Cloth',
    cloth: '#261e24',
    thread: '#f0e7df',
    accent: '#d99a74',
  });
  const { code } = await encodeThemeShareCode(source);
  const wrapped = `${code.slice(0, 24)}\n  ${code.slice(24, 52)}\r\n${code.slice(52)} `;

  const decoded = await decodeThemeShareCode(wrapped);
  assert.equal(decoded.theme.name, 'Wrapped Cloth');
  assert.equal(decoded.theme.colors.cloth, '#261e24');
});

test('decodes plain (:p:) cloth codes directly', async () => {
  const plainCode = encodePlainCode({
    v: 1,
    n: 'Plain Paper',
    c: '#ebe4d6',
    t: '#26211c',
    a: '#8c5a32',
    f: '#26211c',
    d: 'builtin',
    k: 'rainy-moss',
    m: 'rain-threads',
  });

  const decoded = await decodeThemeShareCode(plainCode);
  assert.equal(decoded.theme.name, 'Plain Paper');
  assert.equal(decoded.theme.colorScheme, 'light');
  assert.equal(decoded.theme.customMeta.builtInAmbientKind, 'rainy-moss');
  assert.equal(decoded.theme.customMeta.ambientMotion, 'rain-threads');
});

test('rejects empty, malformed, and invalid cloth codes cleanly', async () => {
  await assert.rejects(() => decodeThemeShareCode(''), /Paste a Yoinui cloth code/);
  await assert.rejects(() => decodeThemeShareCode('hello world'), /start with/);
  await assert.rejects(
    () => decodeThemeShareCode(`${CLOTH_CODE_PREFIX}x:abc`),
    /incomplete or malformed/,
  );
  await assert.rejects(
    () => decodeThemeShareCode(`${CLOTH_CODE_PREFIX}p:!!!bad!!!`),
    /unexpected characters/,
  );
  await assert.rejects(
    () => decodeThemeShareCode(`${CLOTH_CODE_PREFIX}p:${utf8ToBase64Url('not-json')}`),
    /could not be read/,
  );
  await assert.rejects(
    () =>
      decodeThemeShareCode(
        encodePlainCode({ v: 1, n: 'Broken', c: 'red', t: '#ffffff', a: '#d6a46c' }),
      ),
    /invalid cloth colour/,
  );
});
