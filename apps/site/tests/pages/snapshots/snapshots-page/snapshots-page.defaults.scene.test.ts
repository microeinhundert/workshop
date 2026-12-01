// @vitest-environment happy-dom

import { Router } from '@effect/ui';
import { ToastProvider } from '@effect/ui-kit';
import { HtmlLocator } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { SnapshotChoiceSchema } from '#src/features/snapshots/client/snapshot-choice-saves.ts';
import { choiceFailureToast } from '#src/features/snapshots/client/snapshot-choice-toasts.ts';
import { DEFAULT_SNAPSHOT_PREFERENCES, type SnapshotPreferences } from '#src/features/snapshots/model/snapshot-choices.ts';
import { SnapshotFilterDialogEvents } from '#src/features/snapshots/ui/snapshot-filter-dialog/snapshot-filter-dialog-messages.ts';
import { SnapshotFilterDialog } from '#src/features/snapshots/ui/snapshot-filter-dialog/snapshot-filter-dialog.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { DEFAULT_SNAPSHOT_QUERY } from '#src/shared/model/snapshot-query.ts';
import { failedSaving, saved, saving } from '#tests/helpers/snapshot-choice-fixtures.ts';
import { snapshotsPageScene } from '#tests/helpers/snapshots-page-scene.ts';

/**
 * The defaults a person saved: noncommercial licences.
 */
const NONCOMMERCIAL: SnapshotPreferences = {
  ...DEFAULT_SNAPSHOT_PREFERENCES,
  licenceMode: 'noncommercial',
};

/**
 * The choice to save the phone filter as the defaults.
 */
const PHONE_DEFAULTS = SnapshotChoiceSchema.cases.Defaults.make({
  ...DEFAULT_SNAPSHOT_PREFERENCES,
  camera: 'phone',
});

/**
 * The chip that takes the filter that reads `label` off.
 */
const removeChipOf = (label: string) => {
  return HtmlLocator.role('button', {
    name: `Remove ${label}`,
  });
};

/**
 * What the filter dialog sends to ask for the filters to be saved as the person's defaults.
 */
const SAVE_DEFAULTS = SnapshotFilterDialogEvents.RequestedSaveDefaults();

describe('Snapshots page saved search defaults', () => {
  it.effect('searches with the saved defaults, the licence mode among them, while its address names no filter', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene(
        {
          route: StudioRoute.Snapshots(),
        },
        {
          preferences: NONCOMMERCIAL,
        },
      );

      scene.keepPending('snapshots').expect(removeChipOf('Licence: Noncommercial too (adds CC BY-NC, CC BY-NC-SA)')).toExist();
    });
  });

  it.effect('searches with the filters of its address instead, when it names one', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene(
        {
          route: StudioRoute.Snapshots({
            search: {
              ...DEFAULT_SNAPSHOT_QUERY,
              camera: 'phone',
            },
          }),
        },
        {
          preferences: NONCOMMERCIAL,
        },
      );

      scene.keepPending('snapshots').expect(removeChipOf('A phone')).toExist().expect(removeChipOf('Licence: Noncommercial too (adds CC BY-NC, CC BY-NC-SA)')).toBeAbsent();
    });
  });

  it.effect('writes every filter it searches with into the address when the first one changes, so the saved defaults stay', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene(
        {
          route: StudioRoute.Snapshots(),
        },
        {
          preferences: NONCOMMERCIAL,
        },
      );

      scene
        .keepPending('snapshots')
        .childEmit(
          SnapshotFilterDialog,
          SnapshotFilterDialogEvents.RequestedFilter({
            name: 'minMegapixels',
            value: '6',
          }),
        )
        .resolve(
          Router.PatchSearch.make({
            history: 'replace',
            patch: {
              ...DEFAULT_SNAPSHOT_QUERY,
              licenceMode: 'noncommercial',
              minMegapixels: 6,
            },
            route: StudioRoute.Snapshots(),
            scroll: false,
          }),
          'navigated',
        )
        .keepPending('snapshots');
    });
  });

  it.effect('saves the filters of its address as the defaults when asked, but not the free text', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: StudioRoute.Snapshots({
          search: {
            ...DEFAULT_SNAPSHOT_QUERY,
            camera: 'phone',
            text: 'Biergarten',
          },
        }),
      });

      scene.keepPending('snapshots').childEmit(SnapshotFilterDialog, SAVE_DEFAULTS).resolve(saving(PHONE_DEFAULTS), saved(PHONE_DEFAULTS));
    });
  });

  it.effect('tells in a toast that the defaults could not be saved', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: StudioRoute.Snapshots({
          search: {
            ...DEFAULT_SNAPSHOT_QUERY,
            camera: 'phone',
          },
        }),
      });

      scene
        .keepPending('snapshots')
        .childEmit(SnapshotFilterDialog, SAVE_DEFAULTS)
        .resolve(saving(PHONE_DEFAULTS), failedSaving(PHONE_DEFAULTS, 'Studio could not save your defaults'))
        .sent(ToastProvider, choiceFailureToast('Studio could not save your defaults'));
    });
  });
});
