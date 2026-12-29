import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../src/scripts/media.js', import.meta.url), 'utf8');

function fixture({ complete = false, width = 0, decode = () => Promise.resolve(), withVideo = false } = {}) {
  const root = { dataset: { localReady: 'true' }, lang: 'zh-CN' };
  const listeners = {}, observers = [];
  const poster = {};
  const sourceListeners = {};
  const video = {
    poster: '/assets/images/demo.webp', readyState: 0, controls: true, loads: 0, plays: 0,
    addEventListener(name, callback) { this[name] = callback; },
    querySelector: () => ({ addEventListener(name, callback) { sourceListeners[name] = callback; } }),
    focus() {},
    load() { this.loads++; },
    play() { this.plays++; return Promise.resolve(); },
  };
  const play = { hidden: true, addEventListener(name, callback) { this[name] = callback; } };
  const videoFrame = {
    dataset: {}, button: null, setAttribute() {},
    querySelector(selector) {
      if (selector === 'video') return video;
      if (selector === '.case-video-play') return play;
      return this.button;
    },
    append(button) { this.button = button; button.remove = () => { this.button = null; }; },
  };
  const frame = {
    dataset: {}, button: null, setAttribute() {},
    querySelector() { return this.button; },
    append(button) { this.button = button; button.remove = () => { this.button = null; }; },
  };
  const attributes = { src: '/assets/images/photo-960.webp', srcset: '/assets/images/photo-320.webp 320w, /assets/images/photo-960.webp 960w' };
  const image = {
    dataset: { altZh: '现场工程师', altEn: 'Field engineer' },
    complete, naturalWidth: width, decode, isConnected: true,
    closest: () => frame,
    matches: () => true,
    getAttribute: name => attributes[name],
    removeAttribute(name) { delete attributes[name]; this.complete = false; },
    setAttribute(name, value) { attributes[name] = value; this.complete = false; },
  };
  const document = {
    documentElement: root, body: {}, readyState: 'loading',
    querySelectorAll(selector) {
      if (selector === '.media-retry') return [frame.button, videoFrame.button].filter(Boolean);
      if (selector === '[data-video-preview]') return withVideo ? [videoFrame] : [];
      return [image];
    },
    addEventListener: (name, callback) => { listeners[name] = callback; },
    createElement() {
      return {
        dataset: {},
        addEventListener(name, callback) { this[name] = callback; },
      };
    },
  };
  let failSafe;
  runInNewContext(source, {
    document, setTimeout: callback => { failSafe = callback; return 1; },
    Image: function Image() { return poster; },
    clearTimeout: () => {}, addEventListener: (name, callback) => { listeners[name] = callback; },
    MutationObserver: class {
      constructor(callback) { this.callback = callback; observers.push(this); }
      observe() {}
      disconnect() { this.disconnected = true; }
    },
  });
  return { root, image, frame, attributes, observers, failSafe, init: listeners.DOMContentLoaded, listeners, poster, video, play, videoFrame, sourceListeners };
}

test('content skeleton clears without waiting for lazy images', () => {
  const f = fixture();
  assert.equal(f.root.dataset.contentState, 'loading');
  f.init();
  assert.equal(f.root.dataset.contentState, 'ready');
  assert.equal(f.frame.dataset.mediaState, 'pending');
  f.root.dataset.contentState = 'loading';
  f.listeners.pageshow();
  assert.equal(f.root.dataset.contentState, 'ready');
});

test('cached images reveal only after decode and stale gallery decodes cannot reveal a new photo', async () => {
  let decoded;
  const f = fixture({ complete: true, width: 960, decode: () => new Promise(resolve => { decoded = resolve; }) });
  f.init();
  assert.equal(f.frame.dataset.mediaState, 'pending');
  f.image.complete = false;
  f.observers[0].callback([{ target: f.image }]);
  decoded();
  await Promise.resolve();
  assert.equal(f.frame.dataset.mediaState, 'pending');
  f.image.complete = true;
  f.image.naturalWidth = 640;
  const loaded = f.image.onload();
  decoded();
  await loaded;
  assert.equal(f.frame.dataset.mediaState, 'ready');
});

test('a failed image stops shimmering and offers a localized retry with responsive candidates intact', async () => {
  const f = fixture({ complete: true });
  f.init();
  assert.equal(f.frame.dataset.mediaState, 'error');
  assert.match(f.frame.button.textContent, /点击重试/);
  f.root.lang = 'en';
  f.observers[1].callback();
  assert.equal(f.image.alt, 'Field engineer');
  assert.match(f.frame.button.textContent, /Retry/);
  let stopped = false;
  f.frame.button.click({ stopPropagation() { stopped = true; }, preventDefault() {} });
  assert(stopped);
  assert.equal(f.frame.dataset.mediaState, 'pending');
  assert.equal(f.frame.button, null);
  assert.match(f.attributes.srcset, /320w/);
  assert.match(f.attributes.src, /960/);
  f.image.complete = true;
  f.image.naturalWidth = 960;
  await f.image.onload();
  assert.equal(f.frame.dataset.mediaState, 'ready');
});

test('content remains available if initialization cannot finish', () => {
  const f = fixture();
  f.failSafe();
  assert.equal(f.root.dataset.contentState, 'ready');
});

test('content placeholders follow actual deferred localization readiness', () => {
  const f = fixture();
  f.root.dataset.localReady = 'false';
  f.init();
  assert.equal(f.root.dataset.contentState, 'loading');
  f.root.dataset.localReady = 'true';
  f.observers[2].callback();
  assert.equal(f.root.dataset.contentState, 'ready');
  assert(f.observers[2].disconnected);
});

test('newly opened image frames use the image loader and ignore removed images', async () => {
  const f = fixture();
  f.init();
  const qr = { ...f.image, dataset: {}, complete: false };
  f.observers[0].callback([{ type: 'childList', addedNodes: [qr] }]);
  assert.equal(qr.dataset.mediaState, 'pending');
  qr.isConnected = false;
  qr.onerror();
  assert.equal(f.frame.dataset.mediaState, 'pending');
  assert.equal(f.frame.button, null);
});

test('video skeleton tracks the poster separately from the first playback frame', async () => {
  const f = fixture({ withVideo: true });
  f.init();
  assert.equal(f.videoFrame.dataset.mediaState, 'pending');
  assert.equal(f.poster.src, f.video.poster);
  assert.equal(f.video.controls, false);
  assert.equal(f.video.plays, 0);
  await f.poster.onload();
  assert.equal(f.videoFrame.dataset.mediaState, 'ready');
  f.play.click();
  assert.equal(f.videoFrame.dataset.mediaState, 'pending');
  assert.equal(f.play.hidden, true);
  assert.equal(f.video.controls, true);
  f.video.loadeddata();
  assert.equal(f.videoFrame.dataset.mediaState, 'ready');
});

test('a late poster does not clear the playback skeleton and a failed video can retry', async () => {
  const f = fixture({ withVideo: true });
  f.init();
  f.play.click();
  await f.poster.onload();
  assert.equal(f.videoFrame.dataset.mediaState, 'pending');
  f.sourceListeners.error();
  assert.equal(f.videoFrame.dataset.mediaState, 'error');
  assert.match(f.videoFrame.button.textContent, /视频加载失败/);
  f.root.lang = 'en';
  f.observers[1].callback();
  assert.match(f.videoFrame.button.textContent, /Video unavailable/);
  f.videoFrame.button.click({ stopPropagation() {}, preventDefault() {} });
  assert.equal(f.video.loads, 1);
  assert.equal(f.video.plays, 2);
  assert.equal(f.videoFrame.dataset.mediaState, 'pending');
  f.video.canplay();
  assert.equal(f.videoFrame.dataset.mediaState, 'ready');
  assert.equal(f.videoFrame.button, null);
});
