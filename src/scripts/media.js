/* Media loading is independent of native navigation and page presentation. */
(() => {
  const root = document.documentElement;
  root.dataset.mediaEnabled = 'true';
  root.dataset.contentState = 'loading';
  try {
    root.dataset.theme = sessionStorage.getItem('currentToggleState') === 'dark' ? 'dark' : 'light';
  } catch { root.dataset.theme = 'light'; }
  // A failed or unavailable localization script must never leave text concealed.
  const reveal = () => { root.dataset.contentState = 'ready'; };
  const failSafe = setTimeout(reveal, 2500);

  const isChinese = () => root.lang.startsWith('zh');
  function retryLabel(kind) {
    if (kind === 'video') return isChinese() ? '视频加载失败 · 点击重试' : 'Video unavailable · Retry';
    return isChinese() ? '图片加载失败 · 点击重试' : 'Image unavailable · Retry';
  }

  function frameState(frame, value) {
    frame.dataset.mediaState = value;
    frame.setAttribute('aria-busy', String(value === 'pending'));
    frame.querySelector('.media-retry')?.remove();
  }

  function showRetry(frame, kind, reload) {
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'media-retry';
    retry.dataset.mediaRetry = kind;
    retry.textContent = retryLabel(kind);
    retry.addEventListener('click', event => {
      event.stopPropagation();
      event.preventDefault();
      reload();
    });
    frame.append(retry);
    return retry;
  }

  function initVideoPreviews() {
    const previews = document.querySelectorAll('[data-video-preview]');
    if (!previews.length) return;
    // Responsive copies should pause when their breakpoint is hidden.
    const visibility = typeof ResizeObserver === 'function' ? new ResizeObserver(entries => {
      for (const { target, contentRect } of entries) {
        if (!contentRect.width && !target.paused) target.pause();
      }
    }) : null;

    for (const frame of previews) {
      const video = frame.querySelector('video');
      const play = frame.querySelector('.case-video-play');
      if (!video || !play) continue;
      frame.dataset.mediaFrame = '';
      let attempt = 0;

      function ready() {
        if (attempt && frame.dataset.mediaState === 'pending') frameState(frame, 'ready');
      }

      function failed() {
        if (!attempt || frame.dataset.mediaState === 'error') return;
        const restoreFocus = document.activeElement === video;
        video.controls = false;
        frameState(frame, 'error');
        const retry = showRetry(frame, 'video', () => start(true));
        if (restoreFocus) retry.focus({ preventScroll: true });
      }

      function start(reload = false) {
        const currentAttempt = ++attempt;
        if (reload) video.load();
        frameState(frame, video.readyState >= 2 ? 'ready' : 'pending');
        play.hidden = true;
        video.controls = true;
        video.focus({ preventScroll: true });
        video.play().catch(error => {
          if (currentAttempt !== attempt) return;
          if (error.name === 'NotAllowedError' || error.name === 'AbortError') ready();
          else failed();
        });
      }

      video.addEventListener('loadeddata', ready);
      video.addEventListener('canplay', ready);
      video.addEventListener('error', failed);
      video.querySelector('source:last-of-type')?.addEventListener('error', failed);
      play.addEventListener('click', () => start());
      video.controls = false;
      play.hidden = false;
      if (video.poster) {
        frameState(frame, 'pending');
        // A video poster has no load event. The matching image request gives
        // the frame a readiness signal without preloading the video.
        const poster = new Image();
        poster.onload = async () => {
          try { await poster.decode?.(); } catch { /* The browser may already display the poster. */ }
          if (!attempt) frameState(frame, 'ready');
        };
        poster.onerror = () => { if (!attempt) frameState(frame, 'error'); };
        poster.src = video.poster;
      } else frameState(frame, 'ready');
      visibility?.observe(video);
    }
  }

  function init() {
    const imageSelector = 'img[data-media-image]';
    const images = [...document.querySelectorAll(imageSelector)];
    const versions = new WeakMap();
    function localize(image) {
      if (image.dataset.altZh) image.alt = isChinese() ? image.dataset.altZh : image.dataset.altEn;
    }
    function state(image, value) {
      image.dataset.mediaState = value;
      const frame = image.closest('[data-media-frame]');
      if (!frame) return;
      frameState(frame, value);
      if (value !== 'error' || 'home' in frame.dataset) return;
      showRetry(frame, 'image', () => {
        state(image, 'pending');
        // Reset both responsive candidates and fallback so retry issues a fresh
        // native image request while preserving the page's link/flip behavior.
        const src = image.getAttribute('src');
        const srcset = image.getAttribute('srcset');
        image.removeAttribute('srcset');
        image.removeAttribute('src');
        if (srcset) image.setAttribute('srcset', srcset);
        image.setAttribute('src', src);
        watch(image);
      });
    }
    function watch(image) {
      const version = (versions.get(image) || 0) + 1;
      versions.set(image, version);
      const current = () => image.isConnected && versions.get(image) === version;
      localize(image);
      state(image, 'pending');
      const loaded = async () => {
        if (!image.complete) return;
        if (!image.naturalWidth) {
          if (current()) state(image, 'error');
          return;
        }
        try { await image.decode?.(); } catch { /* A decoded fallback can still be displayed. */ }
        if (current() && image.complete && image.naturalWidth) state(image, 'ready');
      };
      image.onload = loaded;
      image.onerror = () => { if (current()) state(image, 'error'); };
      if (image.complete) loaded();
    }
    images.forEach(watch);
    initVideoPreviews();
    const previewImages = images.filter(image =>
      'caseImage' in image.dataset ||
      ('projectCoverImage' in image.dataset && image.closest('.project-detail-cover'))
    );
    if (previewImages.length && typeof HTMLDialogElement !== 'undefined' && HTMLDialogElement.prototype.showModal) {
      import('./image-preview.js').then(({ installImagePreview }) => installImagePreview(previewImages));
    }
    new MutationObserver(records => {
      const changed = new Set();
      records.forEach(record => {
        if (record.type === 'childList') {
          for (const node of record.addedNodes) {
            if (node.matches?.(imageSelector)) changed.add(node);
            node.querySelectorAll?.(imageSelector).forEach(image => changed.add(image));
          }
        } else if (record.target.matches(imageSelector)) changed.add(record.target);
      });
      changed.forEach(image => { if (image.isConnected) watch(image); });
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'srcset'] });
    new MutationObserver(() => {
      images.forEach(localize);
      document.querySelectorAll('.media-retry').forEach(button => {
        button.textContent = retryLabel(button.dataset.mediaRetry);
      });
    }).observe(root, { attributes: true, attributeFilter: ['lang'] });
    // Deferred localization downloads alongside the HTML. Show the reserved
    // text placeholders only until that real work finishes, never until all
    // below-fold images arrive and never for an artificial minimum duration.
    const copyReady = () => {
      if (root.dataset.localReady !== 'true') return false;
      clearTimeout(failSafe);
      reveal();
      return true;
    };
    if (!copyReady()) {
      const copyObserver = new MutationObserver(() => {
        if (copyReady()) copyObserver.disconnect();
      });
      copyObserver.observe(root, { attributes: true, attributeFilter: ['data-local-ready'] });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
  addEventListener('pageshow', reveal);
})();
