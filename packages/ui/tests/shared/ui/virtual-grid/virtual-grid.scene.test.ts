// @vitest-environment happy-dom
import { Html } from '@effect/ui/html';
import { HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Schema } from 'effect';

import { VirtualGrid } from '#src/shared/ui/virtual-grid/virtual-grid.ts';

/**
 * Ten letters, more than the grid under test draws before it is measured.
 */
const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];

/**
 * A component that draws {@link LETTERS} on a virtual grid of the class `letters`, four of them before it is measured.
 */
const LettersHost = Html.component({
  message: Schema.Never,
  model: Schema.Struct({}),
  name: 'LettersHost',
}).make({
  init: Function.constant({}),
  update: ($) => {
    return $.model;
  },
  view: (h) => {
    return h.main.children(
      VirtualGrid(h, {
        cell: (letter: string) => {
          return h.span.children(letter);
        },
        key: 'letters',
        props: {
          class: 'letters',
          initialCount: 4,
          items: LETTERS,
          keyOf: (letter) => {
            return `letter-${letter}`;
          },
        },
      }),
    );
  },
});

/**
 * The grid of the host, drawn as on the server: the mount that measures it is left running, unacknowledged, since it
 * never runs there.
 */
const drawnGrid = () => {
  return HtmlScene.start(LettersHost, {}).get(Locator.attr('role', 'list'));
};

/**
 * The value of one attribute on each cell the grid draws.
 */
const cellAttrs = (name: string) => {
  return Array.map(Locator.all(drawnGrid(), Locator.attr('role', 'listitem')), (cell) => {
    return cell.attrs?.[name];
  });
};

describe('Virtual grid scene', () => {
  it('draws the first cells, each keyed by its item and holding its content', () => {
    const cells = Locator.all(drawnGrid(), Locator.attr('role', 'listitem'));

    assert.deepStrictEqual(
      [cellAttrs('data-key'), Array.map(cells, Locator.textOf)],
      [
        ['letter-a', 'letter-b', 'letter-c', 'letter-d'],
        ['a', 'b', 'c', 'd'],
      ],
    );
  });

  it('places each cell drawn among all the items', () => {
    assert.deepStrictEqual(
      [cellAttrs('aria-posinset'), cellAttrs('aria-setsize')],
      [
        ['1', '2', '3', '4'],
        ['10', '10', '10', '10'],
      ],
    );
  });

  it('lays the cells out in the caller’s grid', () => {
    assert.strictEqual(drawnGrid().attrs?.class, 'letters');
  });
});
