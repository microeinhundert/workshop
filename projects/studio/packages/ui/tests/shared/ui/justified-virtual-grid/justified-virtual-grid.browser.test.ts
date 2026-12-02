import { BrowserHost, Html } from '@effect/ui/html';
import { assert, describe, it } from '@effect/vitest';
import { settled } from '@microeinhundert/test-kit/features/views/lib/component-views.ts';
import { documentContainer } from '@microeinhundert/test-kit/features/views/lib/document-container.ts';
import { Array, Effect, Function, Option, Schema } from 'effect';

import { JustifiedVirtualGrid } from '#src/shared/ui/justified-virtual-grid/justified-virtual-grid.ts';
import { studioTokens } from '#tests/helpers/studio-tokens.ts';

/**
 * Eight square photos in rows aiming at 200px on a grid taken to be 1000px wide, so five fill a row until the grid is
 * measured.
 */
const SquaresHost = Html.component({
  message: Schema.Never,
  model: Schema.Struct({}),
  name: 'SquaresHost',
}).make({
  init: Function.constant({}),
  update: ($) => {
    return $.model;
  },
  view: (h) => {
    return JustifiedVirtualGrid(h, {
      cell: (number: number) => {
        return h.span.children(`Photo ${number}`);
      },
      key: 'squares',
      props: {
        class: 'squares',
        estimatedWidth: 1000,
        initialCount: 8,
        items: Array.range(1, 8),
        keepKey: Option.none(),
        keyOf: (number) => {
          return `square-${number}`;
        },
        ratioOf: Function.constant(1),
        rowHeight: 200,
      },
    });
  },
});

/**
 * How many cells each drawn row of the container holds.
 */
const cellsPerRow = (container: HTMLElement) => {
  return Array.map(Array.fromIterable(container.querySelectorAll('[role="row"]')), (row) => {
    return row.querySelectorAll('[role="cell"]').length;
  });
};

describe('Justified virtual grid in the browser', () => {
  it.live('cuts its rows again at the width it measures', () => {
    return Effect.gen(function* () {
      yield* studioTokens;
      const container = yield* documentContainer;

      container.setAttribute('style', 'width: 404px;');

      yield* BrowserHost.mountEffect(SquaresHost, {}, container);
      yield* settled('the grid has four rows', () => {
        return cellsPerRow(container).length === 4;
      });

      assert.deepStrictEqual(cellsPerRow(container), [2, 2, 2, 2]);
    });
  });

  it.live('cuts its rows again each time it is resized', () => {
    return Effect.gen(function* () {
      yield* studioTokens;
      const container = yield* documentContainer;

      container.setAttribute('style', 'width: 404px;');

      yield* BrowserHost.mountEffect(SquaresHost, {}, container);
      yield* settled('the grid has four rows', () => {
        return cellsPerRow(container).length === 4;
      });
      container.setAttribute('style', 'width: 808px;');
      yield* settled('the grid has two rows', () => {
        return cellsPerRow(container).length === 2;
      });

      assert.deepStrictEqual(cellsPerRow(container), [4, 4]);
    });
  });
});
