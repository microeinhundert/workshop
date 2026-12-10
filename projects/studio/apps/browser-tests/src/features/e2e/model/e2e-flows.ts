import { Array } from 'effect';

import type { SeededState } from '#src/features/run/lib/fresh-site.ts';
import type { ScenarioStep } from '#src/features/scenarios/model/scenario.ts';

/**
 * A critical flow of the Site, checked end to end: what it is seeded with, named after its spec `<name>.spec.ts` in
 * `src/features/e2e/api/specs/`, which walks it and expects what every step leaves behind.
 */
export interface E2eFlow extends SeededState {
  readonly name: string;
}

/**
 * The library of the virtualized grid: 36 images, since one builder seeds at most 6 (`MAX_GENERATIONS`, issue #339):
 * more than the 24 tiles (`FIRST_SCREEN_TILES`) a server render draws, so the grid leaves tiles out; more than a narrow
 * window shows at once; and fewer than the 50 a listing page holds (`PAGE_LIMIT` of `listing-rows.ts`), so the library
 * stays on its one page.
 */
const GRID_LIBRARY: readonly ScenarioStep[] = Array.makeBy(6, (): ScenarioStep => {
  return {
    builder: 'completed-generations',
    count: 6,
  };
});

/**
 * The flows the Site must keep working, each on a Site of its own: connecting, keeping and removing a key; favoriting
 * and deleting images of the library; resizing the window under the viewer of its virtualized grid; listing the
 * favorites of a scrolled library from their top; repeating a result into a group whose images complete; and, in the
 * Snapshot Finder, opening, moving through and closing the lightbox with the scroll position and the filters kept, and
 * a search, filter and look through the gallery, ending in the lightbox, with the keyboard alone.
 */
export const E2E_FLOWS: readonly E2eFlow[] = [
  {
    bflBehaviour: 'success',
    name: 'connect',
    scenario: [],
  },
  {
    bflBehaviour: 'success',
    name: 'library',
    scenario: [
      {
        builder: 'completed-generations',
        count: 2,
      },
      {
        builder: 'failed-generation',
      },
    ],
  },
  {
    bflBehaviour: 'success',
    name: 'grid',
    scenario: GRID_LIBRARY,
  },
  {
    // The grid's library on a Site of its own: the favorites its test sets never reach a grid test.
    bflBehaviour: 'success',
    name: 'favorites',
    scenario: GRID_LIBRARY,
  },
  {
    bflBehaviour: 'success',
    name: 'groups',
    scenario: [
      {
        builder: 'completed-generations',
        count: 1,
      },
    ],
  },
  {
    // The Snapshot Finder's gallery, which the stand-in's fake Commons fills.
    bflBehaviour: 'success',
    name: 'snapshot-lightbox',
    scenario: [
      {
        builder: 'connected-key',
      },
    ],
  },
  {
    bflBehaviour: 'success',
    name: 'snapshot-keyboard',
    scenario: [
      {
        builder: 'connected-key',
      },
    ],
  },
];

/**
 * Folder of the end-to-end specs, inside this package.
 */
const E2E_SPECS = 'src/features/e2e/api/specs';

/**
 * The spec of a flow, by its path inside this package.
 */
export const e2eSpec = (flow: E2eFlow) => {
  return `${E2E_SPECS}/${flow.name}.spec.ts`;
};
