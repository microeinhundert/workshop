// @vitest-environment happy-dom
import { HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Option } from 'effect';

import { imageKey } from '#src/features/results/model/viewer-image.ts';
import { CROWD, GridHost, IMAGES } from '#tests/helpers/image-grid-fixtures.ts';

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
 * The sections of the crowded grid, drawn as on the server: the mounts that measure the grid and move its tiles are
 * left running, unacknowledged, since they never run there.
 */
const crowdedSections = (byDay: boolean) => {
  return HtmlScene.start(GridHost, {
    byDay,
    isCrowded: true,
  }).all(Locator.tag('section'));
};

describe('Image grid scene', () => {
  it('draws the first screen of a section, each tile keyed by its image', () => {
    const crowd = sectionAt(crowdedSections(true), 0);

    assert.deepStrictEqual(cellAttrs(cellsOf(crowd), 'data-key'), Array.map(Array.take(CROWD, 24), imageKey));
  });

  it('places each tile drawn in its whole section', () => {
    const cells = cellsOf(sectionAt(crowdedSections(true), 0));

    assert.deepStrictEqual(cellAttrs(cells, 'aria-posinset'), Array.map(Array.range(1, 24), String));
    assert.deepStrictEqual(Array.dedupe(cellAttrs(cells, 'aria-setsize')), ['30']);
  });

  it('sizes and numbers each day section on its own', () => {
    const sections = crowdedSections(true);

    assert.deepStrictEqual(
      Array.map([sectionAt(sections, 1), sectionAt(sections, 2)], (section) => {
        return cellAttrs(cellsOf(section), 'aria-setsize');
      }),
      [['2', '2'], ['1']],
    );
  });

  it('draws the first screen of one section of every image when it does not section them by day', () => {
    const sections = crowdedSections(false);
    const cells = Array.flatMap(sections, cellsOf);

    assert.deepStrictEqual([sections.length, cells.length, Array.dedupe(cellAttrs(cells, 'aria-setsize'))], [1, 24, [String(CROWD.length + IMAGES.length)]]);
  });
});
