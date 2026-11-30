import { HtmlScene } from '@effect/ui/html/testing';
import { Effect } from 'effect';

import { DEFAULT_SNAPSHOT_PREFERENCES, type SnapshotPreferences } from '#src/features/snapshots/model/snapshot-choices.ts';
import type { SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { SnapshotsPageNoDeps } from '#src/pages/snapshots/snapshots-page/snapshots-page.ts';

/**
 * What a scene of the Snapshot Finder's page loads beside its search before a test starts: the search defaults a person
 * saved (the filters' own until a test names others), no favorite, no rejection, no collection and no membership.
 */
export interface SnapshotsPageSaved {
  readonly preferences?: SnapshotPreferences;
}

/**
 * A scene of the Snapshot Finder's page at the given props, whose saved choices have loaded: it holds the search until
 * its defaults are known, so every test of the page starts from here.
 */
export const snapshotsPageScene = (props: typeof SnapshotsPageProps.Type, saved: SnapshotsPageSaved = {}) => {
  return Effect.map(HtmlScene.make(SnapshotsPageNoDeps, props), (scene) => {
    return scene
      .loaded('preferences', saved.preferences ?? DEFAULT_SNAPSHOT_PREFERENCES)
      .loaded('favorites', {
        favorites: [],
      })
      .loaded('rejections', {
        ids: [],
      })
      .loaded('collections', {
        collections: [],
      })
      .loaded('memberships', {
        memberships: [],
      });
  });
};
