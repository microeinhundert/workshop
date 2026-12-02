// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { TileGrid } from '#src/shared/ui/tile-grid/tile-grid.ts';

import styles from '#src/shared/ui/tile-grid/tile-grid.module.css';

layer(TestHost.layer())('Tile grid', (it) => {
  it.effect('lays its tiles out in the layout it is given', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.div(
          TileGrid(h, {
            props: {
              layout: 'images',
            },
          }).children(h.p.children('A tile')),
          TileGrid(h, {
            props: {
              layout: 'column',
            },
          }),
          TileGrid(h, {
            props: {
              layout: 'folders',
            },
          }),
        );
      });

      const grids = Array.from(view.querySelectorAll(':scope > div > div'), (grid) => {
        return grid.className;
      });

      assert.deepStrictEqual(grids, [styles.images, styles.column, styles.folders]);
      assert.strictEqual(view.querySelector(`.${styles.images} > p`)?.textContent, 'A tile');
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return TileGrid(h, {
          props: {
            layout: 'folders',
          },
        }).children(h.p.children('A tile'));
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
