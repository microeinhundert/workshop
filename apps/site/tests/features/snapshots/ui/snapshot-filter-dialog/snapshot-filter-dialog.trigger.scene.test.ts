// @vitest-environment happy-dom

import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { SnapshotFilterDialog } from '#src/features/snapshots/ui/snapshot-filter-dialog/snapshot-filter-dialog.ts';
import { DEFAULT_SNAPSHOT_QUERY } from '#src/shared/model/snapshot-query.ts';

describe('Snapshot filter dialog trigger scene', () => {
  it.effect('states the dialog it opens on its trigger', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotFilterDialog, {
        isSavedAsDefaults: false,
        query: DEFAULT_SNAPSHOT_QUERY,
      });

      scene
        .expect(
          HtmlLocator.role('button', {
            name: 'Filters',
          }),
        )
        .toHaveAttributes({
          'aria-expanded': 'false',
          'aria-haspopup': 'dialog',
          id: 'open-snapshot-filters',
        });
    });
  });
});
