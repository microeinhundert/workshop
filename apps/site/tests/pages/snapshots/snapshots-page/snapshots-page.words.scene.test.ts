// @vitest-environment happy-dom

import { Router } from '@effect/ui';
import { RadioGroup, RadioGroupEvents } from '@effect/ui-kit';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import type { SnapshotPageSchema } from '@studio/image-search/shared/model/snapshot-page.ts';
import { Effect } from 'effect';

import { SnapshotsPageNoDeps } from '#src/pages/snapshots/snapshots-page/snapshots-page.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { CLEAN_SCAN, commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * A page of one snapshot whose categories say it was taken outdoors.
 */
const OUTDOOR_PAGE: typeof SnapshotPageSchema.Type = {
  scan: CLEAN_SCAN,
  snapshots: [
    {
      ...commonsSnapshotTakenOn(1, '2024-06-02'),
      setting: {
        reasons: ['Category: Beer gardens in Bavaria'],
        status: 'outdoor',
      },
    },
  ],
};

/**
 * The chip of a scene.
 */
const chipOf = (name: string) => {
  return HtmlLocator.role('radio', {
    name,
  });
};

describe('Snapshots page words', () => {
  it.effect('writes the free text into the address as it is typed', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotsPageNoDeps, {
        route: StudioRoute.Snapshots(),
      });

      scene
        .keepPending('snapshots')
        .type(
          HtmlLocator.role('searchbox', {
            name: 'Search',
          }),
          'Biergarten',
        )
        .resolve(
          Router.PatchSearch.make({
            history: 'replace',
            patch: {
              text: 'Biergarten',
            },
            route: StudioRoute.Snapshots(),
            scroll: false,
          }),
          'navigated',
        );
    });
  });

  it.effect('writes a scene chip into the address when it is pressed', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotsPageNoDeps, {
        route: StudioRoute.Snapshots(),
      });

      scene
        .keepPending('snapshots')
        .childEmit(
          RadioGroup,
          RadioGroupEvents.cases.Picked.make({
            value: 'gastronomy',
          }),
        )
        .resolve(
          Router.PatchSearch.make({
            history: 'replace',
            patch: {
              scene: 'gastronomy',
            },
            route: StudioRoute.Snapshots(),
            scroll: false,
          }),
          'navigated',
        );
    });
  });

  it.effect('shows the chip of the address chosen, and clears the scene with its button', () => {
    return Effect.gen(function* () {
      const route = StudioRoute.Snapshots({
        search: {
          scene: 'events',
          text: 'Sommer',
        },
      });

      const scene = yield* HtmlScene.make(SnapshotsPageNoDeps, {
        route,
      });

      scene
        .keepPending('snapshots')
        .expect(chipOf('Events'))
        .toHaveAttribute('aria-checked', 'true')
        .expect(chipOf('Gastronomy'))
        .toHaveAttribute('aria-checked', 'false')
        .click(
          HtmlLocator.role('button', {
            name: 'Clear scene',
          }),
        )
        .resolve(
          Router.PatchSearch.make({
            history: 'replace',
            patch: {
              scene: undefined,
            },
            route,
            scroll: false,
          }),
          'navigated',
        );
    });
  });

  it.effect('shows the evidence of a known setting on the tile', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotsPageNoDeps, {
        route: StudioRoute.Snapshots(),
      });

      scene
        .loaded('snapshots', [OUTDOOR_PAGE])
        .expect(
          HtmlLocator.role('button', {
            name: 'Open Photo 1',
          }),
        )
        .toHaveText('Wikimedia CommonsTaken Jun 2, 2024 · 4000 × 3000 · 12 MPLocation unknownCC BY-SA 4.0 · Credit the creator · Share alikeNo authenticity guaranteeOutdoors · Category: Beer gardens in Bavaria');
    });
  });
});
