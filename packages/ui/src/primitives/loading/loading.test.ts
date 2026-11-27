// @vitest-environment happy-dom
import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { StarIcon } from '@studio/icons/views/star.ts';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { Array, Effect, Schema } from 'effect';

import { Button } from '#src/primitives/button/button.ts';
import { Loading } from '#src/primitives/loading/loading.ts';
import { Placeholder } from '#src/primitives/placeholder/placeholder.ts';
import { reducedMotionCss } from '#tests/helpers/reduced-motion.ts';
import { renderedView } from '#tests/helpers/rendered-view.ts';

import styles from '#src/primitives/loading/loading.module.css';

/**
 * The album's title while it loads, of a typical title's length.
 */
const PLACEHOLDER_TITLE = Placeholder.make(Schema.String, 'An album of typical length');

/**
 * What the album under test hears: its title arriving, and a press of its open button.
 */
const AlbumMessage = UiSchema.TaggedEnum({
  PressedFinish: {},
  PressedOpen: {},
});

/**
 * An album drawn with one view while its title loads and once it has: the title, cover, owner and favorite mark as
 * leaves, an open button inside the region, and a button outside it that finishes loading.
 */
const Album = Html.component({
  message: AlbumMessage,
  model: Schema.Struct({
    isOpened: Schema.Boolean,
    title: Placeholder.shown(Schema.String),
  }),
  name: 'Album',
}).make({
  init: () => {
    return {
      isOpened: false,
      title: PLACEHOLDER_TITLE,
    };
  },
  update: {
    PressedFinish: ($) => {
      return $.evolve({
        title: Placeholder.loaded('Summer'),
      });
    },
    PressedOpen: ($) => {
      return $.evolve({
        isOpened: true,
      });
    },
  },
  view: (h, model) => {
    const isPlaceholder = Placeholder.isPlaceholder(model.title);

    return h.main.children(
      Loading.region(h, {
        props: {
          isLoading: isPlaceholder,
          label: 'Loading the album',
        },
        view: [
          h.h1.children(
            Loading.text(h, {
              props: {
                isPlaceholder,
              },
            }).children(model.title.value),
          ),
          Loading.image(h, {
            props: {
              alt: 'Cover of the album',
              isPlaceholder,
              src: '/cover.webp',
            },
          }),
          Loading.avatar(h, {
            props: {
              isPlaceholder,
            },
          }).children('AB'),
          Loading.icon(h, {
            props: {
              isPlaceholder,
            },
          }).children(StarIcon(h)),
          Button(h, {
            onPress: AlbumMessage.PressedOpen(),
            props: {
              variant: 'secondary',
            },
          }).children(model.isOpened ? 'Opened' : 'Open'),
        ],
      }),
      Button(h, {
        onPress: AlbumMessage.PressedFinish(),
        props: {
          variant: 'text',
        },
      }).children('Finish loading'),
    );
  },
});

/**
 * The album's open button, by its role and name.
 */
const OPEN = HtmlLocator.role('button', {
  name: 'Open',
});

/**
 * The button that finishes loading the album.
 */
const FINISH = HtmlLocator.role('button', {
  name: 'Finish loading',
});

/**
 * The region's announcement.
 */
const STATUS = HtmlLocator.role('status');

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
const renderedAlbum = (isPlaceholder: boolean) => {
  return renderedView((h) => {
    return Loading.region(h, {
      props: {
        isLoading: isPlaceholder,
        label: 'Loading the album',
      },
      view: [
        h.h1.children(
          Loading.text(h, {
            props: {
              isPlaceholder,
            },
          }).children('Summer'),
        ),
        Loading.image(h, {
          props: {
            alt: 'Cover of the album',
            isPlaceholder,
            src: '/cover.webp',
          },
        }),
        Loading.avatar(h, {
          props: {
            isPlaceholder,
          },
        }).children('AB'),
        Loading.icon(h, {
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

  it.effect('keeps the controls in it out of reach while it loads and hands them over once loaded', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Album, {});

      scene
        .expect(OPEN)
        .toBeAbsent()
        .expect(STATUS)
        .toHaveText('Loading the album')
        .click(FINISH)
        .expect(STATUS)
        .toHaveText('')
        .click(OPEN)
        .expect(
          HtmlLocator.role('button', {
            name: 'Opened',
          }),
        )
        .toExist();
    });
  });

  it.effect('stops the shimmer when the person asks to reduce motion', () => {
    return Effect.gen(function* () {
      yield* renderedAlbum(true);

      assert.include(reducedMotionCss(), `.${styles.placeholder} { animation: none; }`);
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
