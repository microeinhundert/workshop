// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { GroupCover } from '#src/features/results/ui/group-cover/group-cover.ts';

import styles from '#src/features/results/ui/group-cover/group-cover.module.css';

/**
 * The cover of a group of two images.
 */
const renderedCover = () => {
  return renderedView((h) => {
    return GroupCover(h, {
      props: {
        images: ['/image/draft/first', '/image/draft/second'],
      },
    });
  });
};

layer(TestHost.layer())('Group cover', (it) => {
  it.effect('lays the group images behind its hero, hidden from assistive technology, the first loading first', () => {
    return Effect.gen(function* () {
      const view = yield* renderedCover();
      const cover = view.querySelector(`.${styles.cover}`);

      assert.strictEqual(cover?.getAttribute('aria-hidden'), 'true');
      assert.deepStrictEqual(
        Array.from(cover?.querySelectorAll('img') ?? [], (image) => {
          return [image.getAttribute('src'), image.getAttribute('fetchpriority')];
        }),
        [
          ['/image/draft/first', 'high'],
          ['/image/draft/second', 'auto'],
        ],
      );
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedCover();

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
