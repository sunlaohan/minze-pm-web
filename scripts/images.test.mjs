import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const manifest = JSON.parse(readFileSync(resolve(root, 'image-manifest.json')));
const routes = JSON.parse(readFileSync(resolve(root, 'reference-manifest.json'))).routes;
const photos = JSON.parse(readFileSync(resolve(root, 'assets-source/unsplash/credits.json'))).entries;
const allVariants = new Map(Object.values(manifest.assets).flatMap(asset => asset.variants.map(v => [v.src, v])));

test('responsive candidates have independent files, accurate descriptors, and compressed bytes', () => {
  for (const asset of Object.values(manifest.assets)) {
    const urls = new Set();
    for (const variant of asset.variants) {
      assert(!urls.has(variant.src), `Fake duplicate srcset: ${variant.src}`);
      urls.add(variant.src);
      assert.equal(statSync(resolve(root, 'public', '.' + variant.src)).size, variant.bytes);
      assert(variant.width <= asset.width, 'Images must not upscale');
    }
  }
  assert(manifest.totals.reduction > .5);
});

test('all page photos are local optimized images with loading states and valid srcset', () => {
  for (const route of routes) {
    const html = readFileSync(resolve(root, route.source), 'utf8');
    for (const [tag] of html.matchAll(/<img\b[^>]*>/g)) {
      assert(tag.includes('data-media-image'), `Unmanaged image on ${route.path}`);
      assert(tag.includes('decoding="async"'));
      const src = tag.match(/\ssrc="([^"]+)"/)?.[1];
      assert(src?.startsWith('/assets/images/') || src?.endsWith('.svg'), `Original/remote image still loaded: ${src}`);
      if (!src.endsWith('.svg')) {
        assert(allVariants.has(src), `Missing image manifest entry: ${src}`);
        for (const candidate of tag.match(/\ssrcset="([^"]+)"/)[1].split(', ')) {
          const [url, width] = candidate.split(' ');
          assert.equal(allVariants.get(url)?.width, parseInt(width));
        }
      }
    }
    if (/^\/(?:projects|blogs|other)\//.test(route.path)) {
      for (const [tag] of html.matchAll(/<img\b[^>]*>/g)) {
        if (tag.includes('data-case-image')) {
          const original = tag.match(/data-image-original="(assets-source\/projects\/[^"]+)"/)?.[1];
          const src = tag.match(/\ssrc="([^"]+)"/)?.[1];
          assert(manifest.assets[original]?.variants.some(image => image.src === src), `Missing product image source on ${route.path}`);
          assert(/data-alt-zh="[^"]+"/.test(tag) && /data-alt-en="[^"]+"/.test(tag), `Missing bilingual product image alt text on ${route.path}`);
        } else if (!tag.includes('avatar') && !tag.includes('data-project-cover-image')) {
          assert(tag.includes('data-photo-key'), `Unreplaced editorial photo on ${route.path}`);
        }
      }
    }
  }
});

test('note covers use their assigned Unsplash photos', () => {
  for (const photo of photos) {
    assert(photo.photoPage.startsWith('https://unsplash.com/photos/'));
    assert(photo.author && photo.licenseUrl && photo.freePhotoVerified);
    if (!photo.route?.startsWith('/blogs/')) continue;
    const listing = readFileSync(resolve(root, 'src/pages/blogs.html'), 'utf8');
    const detail = readFileSync(resolve(root, 'src/pages', '.' + photo.route + '.html'), 'utf8');
    const expected = manifest.assets[photo.source].variants.find(v => v.width === 960).src;
    for (const html of [listing, detail]) {
      const image = [...html.matchAll(/<img\b[^>]*>/g)].map(m => m[0]).find(tag => tag.includes(`data-photo-key="${photo.key}"`));
      assert(image?.includes(`src="${expected}"`), `Inconsistent cover ${photo.key}`);
    }
  }
});

test('project cards, detail covers, and social previews use the same project artwork', () => {
  const coverSources = new Map();
  const usedAssets = new Set();
  for (const route of routes.filter(route => /^\/(?:projects|other)\//.test(route.path))) {
    const html = readFileSync(resolve(root, route.source), 'utf8');
    const tags = [...html.matchAll(/<div class="project-detail-cover">\s*<div[^>]*>\s*(<img\b[^>]*>)/g)].map(match => match[1]);
    assert(tags.length > 0, `Missing cover on ${route.path}`);
    const source = tags[0].match(/data-image-original="(assets-source\/project-covers\/[^"]+)"/)?.[1];
    const cover = manifest.assets[source];
    assert(cover && !usedAssets.has(source), `Missing or reused cover artwork on ${route.path}`);
    usedAssets.add(source);
    coverSources.set(route.path, source);
    for (const tag of tags) {
      const url = tag.match(/\ssrc="([^"]+)"/)?.[1];
      assert(cover.variants.some(variant => variant.src === url), `Unexpected cover image on ${route.path}`);
      assert(tag.includes('loading="eager"') && tag.includes('fetchpriority="high"') && tag.includes(' alt=""'));
    }
    assert(html.match(/<meta property="og:image"[^>]*>/)?.[0].includes(cover.variants.at(-1).src));
    assert(html.match(/<meta name="twitter:image"[^>]*>/)?.[0].includes(cover.variants.at(-1).src));
  }

  for (const route of routes) {
    const html = readFileSync(resolve(root, route.source), 'utf8');
    for (const [, target, content] of html.matchAll(/<a\b[^>]*href="(\/(?:projects|other)\/[^"?#]+)[^"]*"[^>]*>([\s\S]*?)<\/a>/g)) {
      if (!content.includes('<img ')) continue;
      const image = content.match(/<img\b[^>]*\bdata-project-cover-image[^>]*>/)?.[0];
      assert(image?.includes(`data-image-original="${coverSources.get(target)}"`), `Mismatched cover for ${target} on ${route.path}`);
      assert(!content.includes('data-framer-name="Overlay Gradient"'), `Cover overlay on ${route.path}`);
    }
  }
});
