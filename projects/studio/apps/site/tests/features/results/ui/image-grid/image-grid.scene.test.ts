// @vitest-environment happy-dom

import { HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { FocusCell } from '@microeinhundert/studio-ui/shared/ui/virtual-grid/focus-cell.ts';
import { Array, Effect, Function, Option } from 'effect';

import { imageKey } from '#src/features/results/model/viewer-image.ts';
import { CROWD, GridHost, type GridHostProps, IMAGES, INTERLEAVED } from '#tests/helpers/image-grid-fixtures.ts';
import { placedTile } from '#tests/helpers/library-page-scenes.ts';

/**
 * The tile the image viewer gives focus back to as it closes.
 */
const FINAL_FOCUS = Locator.attr('data-final-focus', 'viewer');

/**
 * The cells a section of a scene draws.
 */
const cellsOf = (section: Locator.Node) => {
  return Locator.all(section, Locator.attr('role', 'listitem'));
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
 * The section at a position of a scene's sections; an empty node past the last.
 */
const sectionAt = (sections: readonly Locator.Node[], index: number) => {
  return Option.getOrElse(Array.get(sections, index), Function.constant({}));
};

/**
 * The sections a grid draws, with the motion of each tile it draws, at the given positions of the listing,
 * acknowledged.
 */
const drawnSections = (props: typeof GridHostProps.Type, tiles: readonly number[]) => {
  return Effect.map(HtmlScene.make(GridHost, props), (scene) => {
    return Array.reduce(tiles, scene, (steps, index) => {
      return steps.expectMount(placedTile('none', index));
    }).all(Locator.tag('section'));
  });
};

/**
 * The sections of the crowded grid: by day, the first screen of the crowded day and both earlier days in full;
 * otherwise the first screen of the one section.
 */
const crowdedSections = (byDay: boolean) => {
  const firstScreen = Array.range(0, 23);

  return drawnSections(
    {
      byDay,
      listing: 'crowded',
    },
    byDay ? Array.appendAll(firstScreen, [30, 31, 32]) : firstScreen,
  );
};

describe('Image grid scene', () => {
  it.effect('has the tile that opened the viewer take focus as it is drawn once the viewer is closing', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(GridHost, {
        byDay: false,
        listing: 'few',
        viewer: 'closing',
      });

      scene.expectMount(FocusCell()).expectMount(placedTile('none', 0)).expectMount(placedTile('none', 1)).expectMount(placedTile('none', 2));
    });
  });

  it.effect('leaves focus to the viewer while the tile that opened it is only kept drawn', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(GridHost, {
        byDay: false,
        listing: 'few',
        viewer: 'kept',
      });

      scene.expectMount(placedTile('none', 0)).expectMount(placedTile('none', 1)).expectMount(placedTile('none', 2)).expect(FINAL_FOCUS).toHaveCount(1);
    });
  });

  it.effect('names no tile for the viewer to give focus back to while no viewer covers the grid', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(GridHost, {
        byDay: false,
        listing: 'few',
      });

      scene.expectMount(placedTile('none', 0)).expectMount(placedTile('none', 1)).expectMount(placedTile('none', 2)).expect(FINAL_FOCUS).toBeAbsent();
    });
  });

  it.effect('draws the first screen of a section, each tile keyed by its image', () => {
    return Effect.gen(function* () {
      const sections = yield* crowdedSections(true);
      const crowd = sectionAt(sections, 0);

      assert.deepStrictEqual(cellAttrs(cellsOf(crowd), 'data-key'), Array.map(Array.take(CROWD, 24), imageKey));
    });
  });

  it.effect('places each tile drawn in its whole section', () => {
    return Effect.gen(function* () {
      const sections = yield* crowdedSections(true);
      const cells = cellsOf(sectionAt(sections, 0));

      assert.deepStrictEqual(cellAttrs(cells, 'aria-posinset'), Array.map(Array.range(1, 24), String));
      assert.deepStrictEqual(Array.dedupe(cellAttrs(cells, 'aria-setsize')), ['30']);
    });
  });

  it.effect('sizes and numbers each day section on its own', () => {
    return Effect.gen(function* () {
      const sections = yield* crowdedSections(true);

      assert.deepStrictEqual(
        Array.map([sectionAt(sections, 1), sectionAt(sections, 2)], (section) => {
          return cellAttrs(cellsOf(section), 'aria-setsize');
        }),
        [['2', '2'], ['1']],
      );
    });
  });

  it.effect('draws the first screen of one section of every image when it does not section them by day', () => {
    return Effect.gen(function* () {
      const sections = yield* crowdedSections(false);
      const cells = Array.flatMap(sections, cellsOf);

      assert.deepStrictEqual([sections.length, cells.length, Array.dedupe(cellAttrs(cells, 'aria-setsize'))], [1, 24, [String(CROWD.length + IMAGES.length)]]);
    });
  });

  it.effect('draws a day that runs twice, as favorites starred out of order do, as two sections of their own', () => {
    return Effect.gen(function* () {
      const sections = yield* drawnSections(
        {
          byDay: true,
          listing: 'interleaved',
        },
        [0, 1, 2],
      );

      assert.deepStrictEqual(
        Array.map(sections, (section) => {
          return cellAttrs(cellsOf(section), 'data-key');
        }),
        Array.map(INTERLEAVED, (image) => {
          return [imageKey(image)];
        }),
      );
    });
  });
});
