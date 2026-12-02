// @vitest-environment happy-dom

import type { Html } from '@effect/ui/html';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Array, Effect, Option } from 'effect';

import { VirtualGrid } from '#src/shared/ui/virtual-grid/virtual-grid.ts';

/**
 * A grid of ten numbered links that draws the first four before it is measured.
 */
const NumberedGrid = (h: Html.H<never>) => {
  return VirtualGrid(h, {
    cell: (number: number) => {
      return h.a.attr('href', `/numbers/${number}`).children(`Number ${number}`);
    },
    key: 'numbers',
    props: {
      class: 'numbers',
      initialCount: 4,
      items: Array.range(1, 10),
      keep: Option.none(),
      keyOf: (number) => {
        return `number-${number}`;
      },
    },
  });
};

layer(TestHost.layer())('Virtual grid view', (it) => {
  it.effect('draws the first cells on the server and holds room below them for the rest', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView(NumberedGrid);
      const grid = view.querySelector('[role="list"]');

      assert.deepStrictEqual([grid?.querySelectorAll('[role="listitem"] > a').length, grid?.getAttribute('style')], [4, 'padding-block-start:0px;padding-block-end:240px;overflow-anchor:none']);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView(NumberedGrid);

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
