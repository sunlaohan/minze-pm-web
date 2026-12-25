const labels = {
  zh: {
    preview: '图片预览',
    open: '查看大图',
    close: '关闭预览',
    previous: '上一张',
    next: '下一张',
    zoom: '放大图片',
    fit: '适合窗口',
    loading: '正在加载大图…',
    error: '图片加载失败',
  },
  en: {
    preview: 'Image preview',
    open: 'View full image',
    close: 'Close preview',
    previous: 'Previous image',
    next: 'Next image',
    zoom: 'Zoom in',
    fit: 'Fit to window',
    loading: 'Loading image…',
    error: 'Could not load the image',
  },
};

const icons = {
  zoom: 'M21 21l-5-5M10.5 7v7m-3.5-3.5h7M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z',
  fit: 'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6',
  close: 'm6 6 12 12M18 6 6 18',
  previous: 'm15 6-6 6 6 6',
  next: 'm9 6 6 6-6 6',
};

function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
}

function largestSource(image) {
  // The site's generated srcsets use width descriptors and local URLs.
  let source = image.src || image.currentSrc;
  let largestWidth = 0;
  for (const candidate of image.srcset.split(',')) {
    const [url, descriptor] = candidate.trim().split(/\s+/);
    const width = Number(descriptor?.replace(/w$/, ''));
    if (url && descriptor?.endsWith('w') && width > largestWidth) {
      source = url;
      largestWidth = width;
    }
  }
  return source;
}

export function installImagePreview(images) {
  const root = document.documentElement;
  const language = () => root.lang.startsWith('zh') ? 'zh' : 'en';
  const copy = () => labels[language()];
  const entries = [];
  const dialog = document.createElement('dialog');
  dialog.className = 'image-preview';
  dialog.innerHTML = `
    <div class="image-preview-toolbar">
      <div class="image-preview-pagination">
        <button type="button" data-image-previous>${icon('previous')}</button>
        <span class="image-preview-count" aria-live="polite"></span>
        <button type="button" data-image-next>${icon('next')}</button>
      </div>
      <button type="button" data-image-zoom disabled>${icon('zoom')}</button>
      <button type="button" data-image-close autofocus>${icon('close')}</button>
    </div>
    <div class="image-preview-stage">
      <div class="image-preview-view"></div>
      <div class="image-preview-status" role="status"></div>
    </div>`;

  const pagination = dialog.querySelector('.image-preview-pagination');
  const count = dialog.querySelector('.image-preview-count');
  const view = dialog.querySelector('.image-preview-view');
  const status = dialog.querySelector('.image-preview-status');
  const previous = dialog.querySelector('[data-image-previous]');
  const next = dialog.querySelector('[data-image-next]');
  const zoom = dialog.querySelector('[data-image-zoom]');
  const close = dialog.querySelector('[data-image-close]');
  let gallery = [];
  let index = 0;
  let opener;

  function description({ image, cover }) {
    const localizedAlt = language() === 'zh' ? image.dataset.altZh : image.dataset.altEn;
    const heading = cover?.querySelector('h1');
    const localizedHeading = heading?.querySelector(`[data-case-language="${language()}"]`);
    return localizedAlt || image.alt || (localizedHeading || heading)?.textContent.trim() || '';
  }

  function label(element, value) {
    element.setAttribute('aria-label', value);
    element.title = value;
  }

  function localize() {
    const strings = copy();
    dialog.setAttribute('aria-label', strings.preview);
    label(previous, strings.previous);
    label(next, strings.next);
    label(close, strings.close);
    label(zoom, view.hasAttribute('data-zoomed') ? strings.fit : strings.zoom);
    for (const entry of entries) {
      const alt = description(entry);
      label(entry.button, alt ? `${strings.open}${language() === 'zh' ? '：' : ': '}${alt}` : strings.open);
    }
  }

  function resetZoom() {
    view.removeAttribute('data-zoomed');
    view.removeAttribute('tabindex');
    view.scrollTo(0, 0);
    zoom.innerHTML = icon('zoom');
    label(zoom, copy().zoom);
  }

  function render() {
    const entry = gallery[index];
    const image = document.createElement('img');
    const source = largestSource(entry.image);
    const fallback = entry.image.currentSrc || entry.image.src;
    let triedFallback = false;
    image.alt = description(entry);
    image.draggable = false;
    resetZoom();
    zoom.disabled = true;
    pagination.hidden = gallery.length < 2;
    count.textContent = `${index + 1} / ${gallery.length}`;
    status.textContent = copy().loading;
    view.replaceChildren(image);
    view.dataset.state = 'loading';

    image.addEventListener('load', () => {
      if (!image.isConnected) return;
      view.dataset.state = 'ready';
      status.textContent = '';
      zoom.disabled = false;
    });
    image.addEventListener('error', () => {
      if (!image.isConnected) return;
      if (!triedFallback && fallback && image.src !== fallback) {
        triedFallback = true;
        image.src = fallback;
        return;
      }
      view.dataset.state = 'error';
      status.textContent = copy().error;
    });
    image.src = source;
  }

  function open(entry) {
    gallery = entries.filter(item => item.button.getClientRects().length);
    index = gallery.indexOf(entry);
    if (index < 0) return;
    opener = entry;
    render();
    dialog.showModal();
  }

  function step(offset) {
    if (gallery.length < 2) return;
    index = (index + offset + gallery.length) % gallery.length;
    render();
  }

  for (const image of images) {
    if (image.closest('a,button')) continue;
    const frame = image.closest('[data-media-frame]');
    if (!frame) continue;
    const cover = image.closest('.project-detail-cover');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'image-preview-trigger';
    button.setAttribute('aria-haspopup', 'dialog');
    button.innerHTML = `<span>${icon('zoom')}</span>`;
    const entry = { image, cover, button };
    button.addEventListener('click', () => open(entry));
    frame.append(button);
    entries.push(entry);
  }
  if (!entries.length) return;

  previous.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  close.addEventListener('click', () => dialog.close());
  zoom.addEventListener('click', () => {
    const image = view.firstElementChild;
    if (view.hasAttribute('data-zoomed')) {
      image.style.removeProperty('width');
      resetZoom();
    } else {
      const width = Math.max(image.clientWidth * 2, image.naturalWidth);
      view.setAttribute('data-zoomed', '');
      view.tabIndex = 0;
      image.style.width = `${width}px`;
      zoom.innerHTML = icon('fit');
      label(zoom, copy().fit);
    }
  });
  dialog.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || view.hasAttribute('data-zoomed')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      step(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog || (event.target === view && !view.hasAttribute('data-zoomed'))) dialog.close();
  });
  dialog.addEventListener('close', () => {
    view.replaceChildren();
    const visibleOpener = opener.button.getClientRects().length ? opener
      : entries.find(entry => entry.image.src === opener.image.src && entry.button.getClientRects().length);
    visibleOpener?.button.focus({ preventScroll: true });
  });
  document.body.append(dialog);
  localize();
  new MutationObserver(localize).observe(root, { attributes: true, attributeFilter: ['lang'] });
}
