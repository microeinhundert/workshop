// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { StarIcon } from '@microeinhundert/studio-icons/shared/ui/star.ts';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { stylesheetCss } from '@microeinhundert/test-kit/features/views/lib/stylesheet-css.ts';
import { Array, Effect } from 'effect';

import { LoadingAvatar, LoadingIcon, LoadingImage, LoadingRegion, LoadingText } from '#src/shared/ui/loading/loading.ts';
import { reducedMotionCss } from '#tests/helpers/reduced-motion.ts';

import styles from '#src/shared/ui/loading/loading.module.css';

/**
 * The elements of a rendered album that take a box, each as its tag and its classes but the stand-in's, which only
 * paints.
 */
const boxes = (view: Element) => {
  return Array.map([...view.querySelectorAll(`.${styles.content} > *, h1 > span`)], (element) => {
    return `${element.tagName} ${Array.join(
      Array.filter([...element.classList], (name) => {
        return name !== styles.placeholder;
      }),
      ' ',
    )}`;
  });
};

/**
 * The album as the person sees it before its title has loaded, or once it has.
 */
const renderedAlbum = (isPlaceholder: boolean, isWaiting = false) => {
  return renderedView((h) => {
    return LoadingRegion(h, {
      props: {
        isLoading: isPlaceholder,
        isWaiting,
        label: 'Loading the album',
      },
      view: [
        h.h1.children(
          LoadingText(h, {
            props: {
              isPlaceholder,
            },
          }).children('Summer'),
        ),
        LoadingImage(h, {
          props: {
            alt: 'Cover of the album',
            isPlaceholder,
            src: '/cover.webp',
          },
        }),
        LoadingAvatar(h, {
          props: {
            isPlaceholder,
          },
        }).children('AB'),
        LoadingIcon(h, {
          props: {
            isPlaceholder,
          },
        }).children(StarIcon(h)),
        h.a.attr('href', '/albums').children('All albums'),
      ],
    });
  });
};

layer(TestHost.layer())('Loading region', (it) => {
  it.effect('is busy while it loads, with its content inert and one polite announcement of what loads', () => {
    return Effect.gen(function* () {
      const view = yield* renderedAlbum(true);

      const region = view.querySelector('[aria-busy]');
      const content = region?.firstElementChild;
      const announcements = view.querySelectorAll('output, [role="status"], [aria-live]');

      assert.strictEqual(region?.getAttribute('aria-busy'), 'true');
      assert.isTrue(content?.hasAttribute('inert'));
      assert.strictEqual(announcements.length, 1);
      assert.strictEqual(announcements[0]?.textContent, 'Loading the album');
      assert.isNull(announcements[0]?.closest('[inert]'));
    });
  });

  it.effect('while its loaded content is fetched again, is busy only: its content stays live and nothing is announced', () => {
    return Effect.gen(function* () {
      const view = yield* renderedAlbum(false, true);

      const region = view.querySelector('[aria-busy]');

      assert.strictEqual(region?.getAttribute('aria-busy'), 'true');
      assert.isNull(view.querySelector('[inert]'));
      assert.strictEqual(view.querySelector('output')?.textContent, '');
      assert.strictEqual(view.querySelector('a')?.getAttribute('href'), '/albums');
    });
  });

  it.effect('hides every stand-in from assistive technology and marks it, and loads no image for one', () => {
    return Effect.gen(function* () {
      const view = yield* renderedAlbum(true);

      const leaves = view.querySelectorAll('[data-placeholder]');

      assert.strictEqual(leaves.length, 4);
      assert.isTrue(
        Array.every([...leaves], (leaf) => {
          return leaf.getAttribute('aria-hidden') === 'true' && leaf.classList.contains(styles.placeholder);
        }),
      );
      assert.isNull(view.querySelector('img'));
    });
  });

  it.effect('once loaded, is live: not busy, nothing inert, an empty announcement and the leaves shown', () => {
    return Effect.gen(function* () {
      const view = yield* renderedAlbum(false);

      const content = view.querySelector(`.${styles.content}`);

      assert.isNull(view.querySelector('[aria-busy]'));
      assert.isFalse(content?.hasAttribute('inert'));
      assert.strictEqual(view.querySelector('output')?.textContent, '');
      assert.isNull(view.querySelector('[data-placeholder], [aria-hidden="true"]:not(svg)'));
      assert.strictEqual(view.querySelector('img')?.getAttribute('src'), '/cover.webp');
      assert.strictEqual(view.querySelector('img')?.getAttribute('alt'), 'Cover of the album');
    });
  });

  it.effect('draws a stand-in in the box its content takes, so nothing moves when it arrives', () => {
    return Effect.gen(function* () {
      const loading = yield* renderedAlbum(true);
      const loaded = yield* renderedAlbum(false);

      assert.deepStrictEqual(boxes(loading), boxes(loaded));
      assert.strictEqual(loading.querySelector('h1')?.textContent, loaded.querySelector('h1')?.textContent);
    });
  });

  it.effect('stops the shimmer when the person asks to reduce motion', () => {
    return Effect.gen(function* () {
      yield* renderedAlbum(true);

      assert.include(reducedMotionCss(), `.${styles.placeholder} { animation: none; }`);
    });
  });

  it.effect('stops the sweep of a loading image frame when the person asks to reduce motion', () => {
    return Effect.gen(function* () {
      yield* renderedAlbum(true);

      assert.include(reducedMotionCss(), `.${styles.sheen}::before { animation: none; }`);
    });
  });

  it.effect('lets a press through the sweep of a loading image frame to the control beneath it', () => {
    return Effect.gen(function* () {
      yield* renderedAlbum(true);

      assert.include(stylesheetCss(), `.${styles.sheen}:not(:has(img[data-loaded], [data-fallback]))::before { content: ''; position: absolute; inset: 0; pointer-events: none;`);
    });
  });

  it.effect('sweeps a frame until its image has loaded or its fallback is drawn, not merely until an image is inside it', () => {
    return Effect.gen(function* () {
      yield* renderedAlbum(true);

      assert.notInclude(stylesheetCss(), `.${styles.sheen}:not(:has(img))`);
      assert.include(stylesheetCss(), `.${styles.sheen}:not(:has(img[data-loaded], [data-fallback]))::before`);
    });
  });

  it.effect('breaks no accessibility rule while it loads or once loaded', () => {
    return Effect.gen(function* () {
      const loading = yield* renderedAlbum(true);
      const loadingViolations = yield* accessibilityViolations(loading);
      const loaded = yield* renderedAlbum(false);
      const loadedViolations = yield* accessibilityViolations(loaded);

      assert.deepStrictEqual(loadingViolations, []);
      assert.deepStrictEqual(loadedViolations, []);
    });
  });
});
