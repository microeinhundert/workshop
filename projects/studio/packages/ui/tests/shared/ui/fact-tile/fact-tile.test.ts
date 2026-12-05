// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { FactTile, FactTileMarked } from '#src/shared/ui/fact-tile/fact-tile.ts';

import styles from '#src/shared/ui/fact-tile/fact-tile.module.css';

/**
 * Renders a tile whose value is led by a dot.
 */
const renderedMarked = renderedView((h) => {
  return h.dl.children(
    FactTile(h, {
      props: 'Model',
      view: [
        FactTileMarked(h, {
          props: 'BFL FLUX 3.1 Image',
          view: [h.span.attr('data-mark', '')],
        }),
      ],
    }),
  );
});

layer(TestHost.layer())('FactTileMarked view', (it) => {
  it.effect('leads the words with the mark inside the tile’s value', () => {
    return Effect.gen(function* () {
      const view = yield* renderedMarked;
      const marked = view.querySelector('dd > span');

      assert.deepStrictEqual([marked?.className, marked?.firstElementChild?.matches('[data-mark]'), marked?.lastElementChild?.textContent], [styles.marked, true, 'BFL FLUX 3.1 Image']);
    });
  });
});
