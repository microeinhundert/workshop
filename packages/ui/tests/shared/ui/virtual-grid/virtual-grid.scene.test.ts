// @vitest-environment happy-dom

import { Html } from '@effect/ui/html';
import { HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Function, Option, Schema } from 'effect';

import { VirtualGrid } from '#src/shared/ui/virtual-grid/virtual-grid.ts';

/**
 * Ten letters, more than the grid under test draws before it is measured.
 */
const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];

/**
 * A component that draws {@link LETTERS} on a virtual grid of the class `letters`, four of them before it is measured,
 * keeping the cell of the key `keepKey` in range, and each cell saying whether the grid was scrolling as it was drawn, as `data-scrolling`.
 */
const hostOf = (name: string, keepKey: Option.Option<string>) => {
  return Html.component({
    message: Schema.Never,
    model: Schema.Struct({}),
    name,
  }).make({
    init: Function.constant({}),
    update: ($) => {
      return $.model;
    },
    view: (h) => {
      return h.main.children(
        VirtualGrid(h, {
          cell: (letter: string, { isScrolling }) => {
            return h.span.attr('data-scrolling', String(isScrolling)).children(letter);
          },
          key: 'letters',
          props: {
            class: 'letters',
            initialCount: 4,
            items: LETTERS,
            keepKey,
            keyOf: (letter) => {
              return `letter-${letter}`;
            },
          },
        }),
      );
    },
  });
};

/**
 * The host that keeps no cell in range.
 */
const LettersHost = hostOf('LettersHost', Option.none());

/**
 * The host that keeps the last letter's cell in range.
 */
const KeepingHost = hostOf('KeepingHost', Option.some('letter-j'));

/**
 * The grid of the host as a scene draws it.
 */
const drawnGrid = Effect.map(HtmlScene.make(LettersHost, {}), (scene) => {
  return scene.get(Locator.attr('role', 'list'));
});

/**
 * The grid of the host that keeps a cell in range, as a scene draws it.
 */
const keepingGrid = Effect.map(HtmlScene.make(KeepingHost, {}), (scene) => {
  return scene.get(Locator.attr('role', 'list'));
});

/**
 * The cells a grid draws.
 */
const cellsOf = (grid: Locator.Node) => {
  return Locator.all(grid, Locator.attr('role', 'listitem'));
};

/**
 * The value of one attribute on each of the cells.
 */
const cellAttrs = (cells: readonly Locator.Node[], name: string) => {
  return Array.map(cells, (cell) => {
    return cell.attrs?.[name];
  });
};

describe('Virtual grid scene', () => {
  it.effect('draws the first cells, each keyed by its item and holding its content', () => {
    return Effect.gen(function* () {
      const grid = yield* drawnGrid;
      const cells = cellsOf(grid);

      assert.deepStrictEqual(
        [cellAttrs(cells, 'data-key'), Array.map(cells, Locator.textOf)],
        [
          ['letter-a', 'letter-b', 'letter-c', 'letter-d'],
          ['a', 'b', 'c', 'd'],
        ],
      );
    });
  });

  it.effect('places each cell drawn among all the items', () => {
    return Effect.gen(function* () {
      const grid = yield* drawnGrid;
      const cells = cellsOf(grid);

      assert.deepStrictEqual(
        [cellAttrs(cells, 'aria-posinset'), cellAttrs(cells, 'aria-setsize')],
        [
          ['1', '2', '3', '4'],
          ['10', '10', '10', '10'],
        ],
      );
    });
  });

  it.effect('draws the cell it is asked to keep in range, though it is past the first cells', () => {
    return Effect.gen(function* () {
      const grid = yield* keepingGrid;

      assert.include(cellAttrs(cellsOf(grid), 'data-key'), 'letter-j');
    });
  });

  it.effect('lays the cells out in the caller’s grid', () => {
    return Effect.gen(function* () {
      const grid = yield* drawnGrid;

      assert.strictEqual(grid.attrs?.class, 'letters');
    });
  });
});
