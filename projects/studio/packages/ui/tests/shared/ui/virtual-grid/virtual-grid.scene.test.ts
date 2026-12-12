// @vitest-environment happy-dom

import { UiSchema } from '@effect/ui';
import { VirtualList, VirtualListScrollTarget } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, Schema } from 'effect';

import { ButtonControl } from '#src/shared/ui/button/button.ts';
import { FocusCell } from '#src/shared/ui/virtual-grid/focus-cell.ts';
import { SCROLLING_GRID, VirtualGrid } from '#src/shared/ui/virtual-grid/virtual-grid.ts';

/**
 * Ten letters, more than the grid under test draws before it is measured.
 */
const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];

/**
 * What the host under test hears: the last letter's cell kept in range, as the request of an id, taking focus as it is
 * drawn or not.
 */
const HostMessage = UiSchema.TaggedEnum({
  KeptCell: {
    id: Schema.Int,
    refocus: Schema.Boolean,
  },
});

/**
 * A component that draws {@link LETTERS} on a virtual grid of the class `letters`, four of them before it is measured,
 * and each cell saying whether the grid was scrolling as it was drawn, as `data-scrolling`. Its buttons keep the last
 * letter's cell in range, as the request of the id they carry.
 */
const Host = Html.component({
  message: HostMessage,
  model: Schema.Struct({
    keep: Schema.Option(
      Schema.Struct({
        id: Schema.Int,
        key: Schema.String,
        refocus: Schema.Boolean,
      }),
    ),
  }),
  name: 'Host',
}).make({
  init: () => {
    return {
      keep: Option.none(),
    };
  },
  update: {
    KeptCell: ($, { id, refocus }) => {
      return $.evolve({
        keep: Option.some({
          id,
          key: 'letter-j',
          refocus,
        }),
      });
    },
  },
  view: (h, model) => {
    return h.main.children(
      ButtonControl(h, {
        onPress: HostMessage.KeptCell({
          id: 1,
          refocus: false,
        }),
        props: {
          variant: 'secondary',
        },
      }).children('Keep'),
      ButtonControl(h, {
        onPress: HostMessage.KeptCell({
          id: 2,
          refocus: false,
        }),
        props: {
          variant: 'secondary',
        },
      }).children('Keep again'),
      ButtonControl(h, {
        onPress: HostMessage.KeptCell({
          id: 3,
          refocus: true,
        }),
        props: {
          variant: 'secondary',
        },
      }).children('Keep and focus'),
      VirtualGrid(h, {
        cell: (letter: string, { isScrolling }) => {
          return h.span.attr('data-scrolling', String(isScrolling)).children(letter);
        },
        key: 'letters',
        props: {
          class: 'letters',
          initialCount: 4,
          items: LETTERS,
          keep: model.keep,
          keyOf: (letter) => {
            return `letter-${letter}`;
          },
        },
      }),
    );
  },
});

/**
 * A button of the host, by its name.
 */
const buttonNamed = (name: string) => {
  return HtmlLocator.role('button', {
    name,
  });
};

/**
 * The grid of the host.
 */
const GRID = Locator.attr('role', 'list');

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

/**
 * The Model of a list at rest that carried out no scroll request.
 */
const RESTING_LIST = {
  announced: null,
  atEnd: false,
  atStart: true,
  dataset: null,
  epoch: 0,
  focused: null,
  gap: 0,
  height: 0,
  lanes: 1,
  lead: 0,
  length: 0,
  offset: 0,
  overflowing: false,
  position: null,
  scroll: null,
  scrolling: false,
  sizes: {},
  width: 0,
};

/**
 * The Model of the grid's list while the page scrolls, decoded with the kit's own schema.
 */
const scrollingList: Effect.Effect<unknown, Schema.SchemaError> = Schema.decodeEffect(VirtualList.model)({
  ...RESTING_LIST,
  scrolling: true,
});

/**
 * The Model of a list that carried out the request to keep the last letter's cell in range under the id 1, as the
 * host's first button asks, decoded with the kit's own schema.
 */
const keptOnce: Effect.Effect<unknown, Schema.SchemaError> = Schema.decodeEffect(VirtualList.model)({
  ...RESTING_LIST,
  scroll: {
    done: true,
    scrollTo: {
      align: 'nearest',
      id: 1,
      target: VirtualListScrollTarget.Key({
        key: 'letter-j',
      }),
    },
  },
});

describe('Virtual grid scene', () => {
  it.effect('draws the first cells, each keyed by its item and holding its content', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Host, {});
      const cells = cellsOf(scene.get(GRID));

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
      const scene = yield* HtmlScene.make(Host, {});
      const cells = cellsOf(scene.get(GRID));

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
      const scene = yield* HtmlScene.make(Host, {});

      scene.click(buttonNamed('Keep'));

      assert.include(cellAttrs(cellsOf(scene.get(GRID)), 'data-key'), 'letter-j');
    });
  });

  it.effect('draws nothing new for a request equal to the one the list already carried out', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Host, {});
      const carried = yield* keptOnce;

      scene.givenChild(VirtualList, 'letters', carried).click(buttonNamed('Keep'));

      assert.notInclude(cellAttrs(cellsOf(scene.get(GRID)), 'data-key'), 'letter-j');
    });
  });

  it.effect('scrolls again to the cell under a new id', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Host, {});
      const carried = yield* keptOnce;

      scene.givenChild(VirtualList, 'letters', carried).click(buttonNamed('Keep again'));

      assert.include(cellAttrs(cellsOf(scene.get(GRID)), 'data-key'), 'letter-j');
    });
  });

  it.effect('hands focus to the cell it keeps in range as the cell is drawn, when asked to', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Host, {});

      scene.click(buttonNamed('Keep and focus')).expectMount(FocusCell());
    });
  });

  it.effect('leaves focus alone while the cell it keeps in range is not asked to take it', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Host, {});

      scene.click(buttonNamed('Keep'));

      assert.include(cellAttrs(cellsOf(scene.get(GRID)), 'data-key'), 'letter-j');
    });
  });

  it.effect('lays the cells out in the caller’s grid', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Host, {});

      assert.strictEqual(scene.get(GRID).attrs?.class, 'letters');
    });
  });

  it.effect('tells each cell that the list is scrolling while it is', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Host, {});

      const scrolling = yield* scrollingList;

      scene.givenChild(VirtualList, 'letters', scrolling);

      assert.deepStrictEqual(cellAttrs(Locator.all(scene.get(GRID), Locator.tag('span')), 'data-scrolling'), ['true', 'true', 'true', 'true']);
    });
  });

  it.effect('takes no pointer while the list is scrolling, so no hover starts on a cell that slides under a still pointer', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Host, {});

      const scrolling = yield* scrollingList;

      scene.givenChild(VirtualList, 'letters', scrolling);

      assert.strictEqual(scene.get(GRID).attrs?.class, `letters ${SCROLLING_GRID}`);
    });
  });
});
