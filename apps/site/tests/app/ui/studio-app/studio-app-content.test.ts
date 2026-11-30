import { assert, describe, it } from '@effect/vitest';

import { pageKeyOf } from '#src/app/ui/studio-app/studio-app-content.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

describe('Studio app page keys', () => {
  it('give the Snapshot Finder search and its favorites one key', () => {
    assert.strictEqual(pageKeyOf(StudioRoute.Snapshots()), pageKeyOf(StudioRoute.SnapshotFavorites()));
  });

  it('give two routes of other pages their own keys', () => {
    assert.notStrictEqual(pageKeyOf(StudioRoute.Library()), pageKeyOf(StudioRoute.Groups()));
  });
});
