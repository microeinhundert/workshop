// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { AmbientBackdrop } from '#src/shared/ui/ambient-backdrop/ambient-backdrop.ts';

import styles from '#src/shared/ui/ambient-backdrop/ambient-backdrop.module.css';

/**
 * Renders the backdrop of a picture.
 */
const renderedBackdrop = renderedView((h) => {
  return AmbientBackdrop(h, {
    props: {
      sizes: '100vw',
      src: '/photo.jpg',
      srcset: '',
    },
  });
});

layer(TestHost.layer())('AmbientBackdrop view', (it) => {
  it.effect('hides a blurred copy of the picture from assistive technology', () => {
    return Effect.gen(function* () {
      const view = yield* renderedBackdrop;
      const backdrop = view.querySelector(`.${styles.backdrop}`);
      const copy = backdrop?.querySelector('img');

      assert.deepStrictEqual([backdrop?.getAttribute('aria-hidden'), copy?.getAttribute('src'), copy?.getAttribute('alt'), copy?.classList.contains(styles.ambient)], ['true', '/photo.jpg', '', true]);
    });
  });
});
