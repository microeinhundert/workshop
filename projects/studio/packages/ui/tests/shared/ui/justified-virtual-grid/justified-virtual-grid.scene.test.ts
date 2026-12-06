// @vitest-environment happy-dom

import { UiSchema } from '@effect/ui';
import { VirtualList, VirtualListEvents } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';
import { HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Function, Option, Schema } from 'effect';

import { JustifiedVirtualGrid } from '#src/shared/ui/justified-virtual-grid/justified-virtual-grid.ts';
import { SCROLLING_GRID } from '#src/shared/ui/virtual-grid/virtual-grid.ts';

/**
 * A photo of the gallery under test: its name and its aspect ratio.
 */
interface Photo {
  readonly name: string;
  readonly ratio: number;
}

/**
 * Twelve photos of mixed orientation: at the estimated 1000px and rows aiming at 200px, each three of them fill a row.
 */
const PHOTOS: readonly Photo[] = Array.map(Array.range(1, 12), (number) => {
  return {
    name: `photo-${number}`,
    ratio: [2, 2, 1.6][number % 3] ?? 1,
  };
});

/**
 * A component that draws {@link PHOTOS} on a justified grid, six of them before it is measured, keeping the photo of
 * the key `keepKey` in range.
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
        JustifiedVirtualGrid(h, {
          cell: (photo: Photo) => {
            return h.span.children(photo.name);
          },
          key: 'photos',
          props: {
            class: 'photos',
            estimatedWidth: 1000,
            initialCount: 6,
            items: PHOTOS,
            keepKey,
            keyOf: (photo) => {
              return photo.name;
            },
            ratioOf: (photo) => {
              return photo.ratio;
            },
            rowHeight: 200,
          },
        }),
      );
    },
  });
};

/**
 * What the loading host hears: its grid reached its end.
 */
const LoadingHostMessage = UiSchema.TaggedEnum({
  ReachedEnd: {},
});

/**
 * A component that draws {@link PHOTOS} on a justified grid and counts how often the page reached the grid's end.
 */
const LoadingHost = Html.component({
  message: LoadingHostMessage,
  model: Schema.Finite,
  name: 'LoadingHost',
}).make({
  init: Function.constant(0),
  update: {
    ReachedEnd: ($) => {
      return $.set($.model + 1);
    },
  },
  view: (h, reached) => {
    return h.main.children(
      h.output.children(String(reached)),
      JustifiedVirtualGrid(h, {
        cell: (photo: Photo) => {
          return h.span.children(photo.name);
        },
        key: 'photos',
        onReachEnd: LoadingHostMessage.ReachedEnd(),
        props: {
          class: 'photos',
          estimatedWidth: 1000,
          initialCount: 6,
          items: PHOTOS,
          keepKey: Option.none(),
          keyOf: (photo) => {
            return photo.name;
          },
          ratioOf: (photo) => {
            return photo.ratio;
          },
          rowHeight: 200,
        },
      }),
    );
  },
});

/**
 * The host that keeps no photo in range.
 */
const PhotosHost = hostOf('PhotosHost', Option.none());

/**
 * The host that keeps the last photo in range.
 */
const KeepingHost = hostOf('KeepingHost', Option.some('photo-12'));

/**
 * The rows a host's grid draws, as a scene draws it.
 */
const drawnRows = (host: typeof PhotosHost) => {
  return Effect.map(HtmlScene.make(host, {}), (scene) => {
    return Locator.all(scene.get(Locator.attr('role', 'table')), Locator.attr('role', 'row'));
  });
};

/**
 * The keys of the cells of each row.
 */
const cellKeys = (rows: readonly Locator.Node[]) => {
  return Array.map(rows, (row) => {
    return Array.map(Locator.all(row, Locator.attr('role', 'cell')), (cell) => {
      return cell.attrs?.['data-key'];
    });
  });
};

/**
 * The Model of the gallery's list while the page scrolls, decoded with the kit's own schema.
 */
const scrollingList: Effect.Effect<unknown, Schema.SchemaError> = Schema.decodeEffect(VirtualList.model)({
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
  scrolling: true,
  sizes: {},
  width: 0,
});

describe('Justified virtual grid scene', () => {
  it.effect('draws the first photos in rows that each fill the width, in reading order', () => {
    return Effect.gen(function* () {
      const rows = yield* drawnRows(PhotosHost);

      assert.deepStrictEqual(cellKeys(rows), [
        ['photo-1', 'photo-2', 'photo-3'],
        ['photo-4', 'photo-5', 'photo-6'],
      ]);
    });
  });

  it.effect('places each row among all the rows', () => {
    return Effect.gen(function* () {
      const rows = yield* drawnRows(PhotosHost);

      assert.deepStrictEqual(
        Array.map(rows, (row) => {
          return row.attrs?.['aria-rowindex'];
        }),
        ['1', '2'],
      );
    });
  });

  it.effect('draws the row of the photo it is asked to keep in range, though it is past the first rows', () => {
    return Effect.gen(function* () {
      const rows = yield* drawnRows(KeepingHost);

      assert.include(Array.flatten(cellKeys(rows)), 'photo-12');
    });
  });

  it.effect('tells its owner when the page scrolls to its end', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(LoadingHost, {});

      scene
        .childEmit(
          VirtualList,
          'photos',
          VirtualListEvents.Scrolled({
            atEnd: true,
            atStart: false,
            first: 6,
            height: 800,
            last: 11,
            length: 1600,
            offset: 800,
            scrolling: false,
          }),
        )
        .expect(Locator.tag('output'))
        .toHaveText('1');
    });
  });

  it.effect('takes no pointer while the list is scrolling, so no hover starts on a photo that slides under a still pointer', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(PhotosHost, {});

      const scrolling = yield* scrollingList;

      scene.givenChild(VirtualList, 'photos', scrolling);

      assert.strictEqual(scene.get(Locator.attr('role', 'rowgroup')).attrs?.class, SCROLLING_GRID);
    });
  });
});
