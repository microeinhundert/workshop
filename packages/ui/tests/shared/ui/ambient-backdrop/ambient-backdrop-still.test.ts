// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { renderedView } from '@studio/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { AmbientBackdropStill } from '#src/shared/ui/ambient-backdrop/ambient-backdrop-still.ts';

import styles from '#src/shared/ui/ambient-backdrop/ambient-backdrop.module.css';

/**
 * Renders the blurred copy of an inline picture.
 */
const renderedStill = renderedView((h) => {
  return h.div.children(
    AmbientBackdropStill(h, {
      props: 'data:image/png;base64,AAAA',
    }),
  );
});

layer(TestHost.layer())('AmbientBackdropStill view', (it) => {
  it.effect('draws the picture as a hidden, unnamed image in the ambient look', () => {
    return Effect.gen(function* () {
      const view = yield* renderedStill;
      const backdrop = view.querySelector('span');
      const image = backdrop?.querySelector('img');

      assert.deepStrictEqual(
        [backdrop?.className, backdrop?.getAttribute('aria-hidden'), image?.className, image?.getAttribute('alt'), image?.getAttribute('src')],
        [styles.backdrop, 'true', styles.ambient, '', 'data:image/png;base64,AAAA'],
      );
    });
  });
});
