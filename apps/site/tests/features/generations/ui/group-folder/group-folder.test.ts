// @vitest-environment happy-dom
import { Html } from '@effect/ui/html';
import { HtmlScene } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { renderedView } from '@studio/test-kit/rendered-view.ts';
import { Motion } from '@studio/ui/primitives/motion/motion.ts';
import { Effect, Schema } from 'effect';

import type { GroupCardSchema } from '#src/features/generations/model/listing-views.ts';
import { GroupFolder } from '#src/features/generations/ui/group-folder/group-folder.ts';
import { groupCard } from '#tests/helpers/listing-cards.ts';

import styles from '#src/features/generations/ui/group-folder/group-folder.module.css';
import aura from '@studio/ui/primitives/thinking-aura/thinking-aura.module.css';

/**
 * A ready group of four images with a cover.
 */
const COVERED = {
  ...groupCard('covered'),
  imageUrl: '/image/draft/covered-1',
};

/**
 * Renders the folder of `card` in a grid; succeeds with the folder.
 */
const renderedFolder = Effect.fn('renderedFolder')(function* (card: typeof GroupCardSchema.Type, isPlaceholder: boolean) {
  const view = yield* renderedView((h) => {
    return h.main.children(
      GroupFolder(h, {
        card,
        enter: 'none',
        index: 0,
        isPlaceholder,
      }),
    );
  });

  return view.querySelector(`.${styles.folder}`);
});

/**
 * A component that draws the covered folder second in its listing, entering as its props say.
 */
const FolderHost = Html.component({
  message: Schema.Never,
  model: Schema.Struct({}),
  name: 'FolderHost',
  props: Schema.Struct({
    enter: Schema.Literals(['none', 'rise']),
  }),
}).make({
  init: () => {
    return {};
  },
  update: ($) => {
    return $.model;
  },
  view: (h) => {
    return h.main.children(
      GroupFolder(h, {
        card: COVERED,
        enter: h.props.enter,
        index: 1,
        isPlaceholder: false,
      }),
    );
  },
});

layer(TestHost.layer())('Group folder', (it) => {
  it.effect('enters as asked and glides by its place in the listing', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(FolderHost, {
        enter: 'rise',
      });

      scene.expectMount(
        Motion.Animate({
          enter: 'rise',
          isLeaving: false,
          layout: '1',
        }),
      );
    });
  });

  it.effect('links to the group by its name and piles its cover three deep over its size and day', () => {
    return Effect.gen(function* () {
      const folder = yield* renderedFolder(COVERED, false);

      assert.deepStrictEqual(
        [folder?.getAttribute('href'), folder?.getAttribute('aria-label'), folder?.querySelector('strong')?.textContent, folder?.querySelector(`.${styles.summary}`)?.textContent],
        ['/groups/draft/covered', 'Group of 4 images, Nov 18, 2026', '4 images', 'Nov 18, 2026'],
      );
      assert.deepStrictEqual(
        Array.from(folder?.querySelectorAll(`.${styles.stack} > div`) ?? [], (card) => {
          return [card.className, card.querySelector('img')?.getAttribute('src')];
        }),
        [
          [styles.back, '/image/draft/covered-1'],
          [styles.middle, '/image/draft/covered-1'],
          [styles.front, '/image/draft/covered-1'],
        ],
      );
    });
  });

  it.effect('shows the progress of a generating group beside a spinner, with the aura on its coverless front card', () => {
    return Effect.gen(function* () {
      const folder = yield* renderedFolder(groupCard('generating', 1), false);

      assert.strictEqual(folder?.querySelector(`.${styles.summary}`)?.textContent, '1 of 4 ready');
      assert.isNotNull(folder?.querySelector(`.${styles.front} .${aura.aura}`));
      assert.isNull(folder?.querySelector('img'));
    });
  });

  it.effect('stands in for a loading group as an unnamed folder that links nowhere, its caption as shimmering bars', () => {
    return Effect.gen(function* () {
      const folder = yield* renderedFolder(COVERED, true);

      assert.deepStrictEqual([folder?.getAttribute('href'), folder?.getAttribute('aria-label')], [null, null]);
      assert.strictEqual(folder?.querySelectorAll(`.${styles.label} [data-placeholder]`).length, 2);
    });
  });

  it.effect('passes every accessibility check, loaded and loading', () => {
    return Effect.gen(function* () {
      const loaded = yield* renderedFolder(COVERED, false);
      const loading = yield* renderedFolder(COVERED, true);

      const violations = [...(yield* accessibilityViolations(loaded ?? document.body)), ...(yield* accessibilityViolations(loading ?? document.body))];

      assert.deepStrictEqual(violations, []);
    });
  });
});
