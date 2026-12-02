// @vitest-environment happy-dom

import type { Html } from '@effect/ui/html';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Array, Effect, Function, Option } from 'effect';

import { JustifiedVirtualGrid } from '#src/shared/ui/justified-virtual-grid/justified-virtual-grid.ts';

/**
 * A gallery of twelve linked landscape photos, each 2:1, in rows aiming at 200px on a grid taken to be 1000px wide, so
 * three photos fill a row at 165.33px, and the first six photos take two of the four rows: the room for the other two is
 * their height and their gap below, twice 169.33px.
 */
const PhotoGrid = (h: Html.H<never>) => {
  return JustifiedVirtualGrid(h, {
    cell: (number: number) => {
      return h.a.attr('href', `/photos/${number}`).children(`Photo ${number}`);
    },
    key: 'photos',
    props: {
      class: 'photos',
      estimatedWidth: 1000,
      initialCount: 6,
      items: Array.range(1, 12),
      keepKey: Option.none(),
      keyOf: (number) => {
        return `photo-${number}`;
      },
      ratioOf: Function.constant(2),
      rowHeight: 200,
    },
  });
};

layer(TestHost.layer())('Justified virtual grid view', (it) => {
  it.effect('draws the rows of the first photos on the server and holds room below them for the rest', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView(PhotoGrid);
      const rowgroup = view.querySelector('[role="rowgroup"]');

      assert.deepStrictEqual([rowgroup?.querySelectorAll('[role="row"]').length, rowgroup?.querySelectorAll('[role="cell"] > a').length, rowgroup?.getAttribute('style')], [2, 6, 'padding-block-start:0px;padding-block-end:338.66px;overflow-anchor:none']);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView(PhotoGrid);

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
