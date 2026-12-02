import { assert, describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { firstOf } from '@microeinhundert/test-kit/shared/lib/first-of.ts';
import { answerAlways, recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Effect } from 'effect';

import { scriptedSnapshotSearch } from '#tests/helpers/scripted-snapshot-provider.ts';
import { detailUnder, lastPage, recentSnapshot, recentSnapshots, snapshotToolStudio } from '#tests/helpers/snapshot-tools.ts';

describe('Finding a scene and attaching it from the chat', () => {
  it.live('goes from snapshot_search through compose_create and compose_attach_snapshot to a draft with the scene attached', () => {
    return Effect.gen(function* () {
      const found = yield* recentSnapshot(1);

      const fixture = yield* snapshotToolStudio({
        details: [detailUnder(1, 'cc-by-sa')],
        search: () => {
          return lastPage([found]);
        },
      });

      const page = yield* fixture.tool('snapshot_search', {
        text: 'beer garden',
      });

      const snapshot = yield* firstOf(page.snapshots);
      const draft = yield* fixture.tool('compose_create');

      const attached = yield* fixture.tool('compose_attach_snapshot', {
        draftId: draft.id,
        snapshotId: snapshot.id,
      });

      const state = yield* fixture.tool('compose_draft_state', {
        draftId: draft.id,
      });

      assert.strictEqual(attached.scene?.provenance?.snapshotId, snapshot.id);
      assert.strictEqual(state.scene?.provenance?.snapshotId, snapshot.id);
      assert.deepStrictEqual(state.scene?.provenance?.licence.kind, 'cc-by-sa');
      assert.strictEqual(state.scene?.provenance?.variant, 'original');
      assert.strictEqual(state.scene?.mime, 'image/jpeg');
    });
  });

  it.live('goes from a pasted snapshot ID through compose_create and compose_attach_snapshot to a draft with the scene attached', () => {
    return Effect.gen(function* () {
      const fixture = yield* snapshotToolStudio({
        details: [detailUnder(7, 'cc-by')],
        search: () => {
          return lastPage([]);
        },
      });

      const draft = yield* fixture.tool('compose_create');

      const attached = yield* fixture.tool('compose_attach_snapshot', {
        draftId: draft.id,
        snapshotId: 'commons:7',
      });

      assert.strictEqual(attached.id, draft.id);
      assert.strictEqual(attached.scene?.provenance?.snapshotId, 'commons:7');
      assert.strictEqual(attached.scene?.provenance?.sourceUrl, 'https://commons.wikimedia.org/wiki/File:Photo_7.jpg');
    });
  });

  it.live('replaces the scene a draft had with the snapshot', () => {
    return Effect.gen(function* () {
      const fixture = yield* snapshotToolStudio({
        details: [detailUnder(7, 'cc-by'), detailUnder(8, 'cc-by')],
        search: () => {
          return lastPage([]);
        },
      });

      const draft = yield* fixture.tool('compose_create');

      yield* fixture.tool('compose_attach_snapshot', {
        draftId: draft.id,
        snapshotId: 'commons:7',
      });

      const replaced = yield* fixture.tool('compose_attach_snapshot', {
        draftId: draft.id,
        snapshotId: 'commons:8',
      });

      assert.strictEqual(replaced.scene?.provenance?.snapshotId, 'commons:8');
    });
  });

  it.live('searches by the free text, the place and scene presets and the filters the call names', () => {
    return Effect.gen(function* () {
      const search = scriptedSnapshotSearch();

      answerAlways(search, () => {
        return lastPage([]);
      });

      const fixture = yield* snapshotToolStudio({
        details: [],
        search: search.run,
      });

      yield* fixture.tool('snapshot_search', {
        minMegapixels: 8,
        orientation: 'landscape',
        scene: 'gastronomy',
        setting: 'outdoor',
        text: 'Biergarten',
      });

      const [query] = yield* firstOf(recordedCalls(search));

      assert.include(query.query, 'Biergarten');
      assert.include(query.query, 'beer garden');
    });
  });

  it.live('lists each snapshot with its place and capture date and the evidence for both, its size, licence class and authenticity status', () => {
    return Effect.gen(function* () {
      const found = yield* recentSnapshot(3);

      const fixture = yield* snapshotToolStudio({
        details: [],
        search: () => {
          return lastPage([found]);
        },
      });

      const page = yield* fixture.tool('snapshot_search');
      const summary = yield* firstOf(page.snapshots);

      assert.deepStrictEqual(summary, {
        authenticity: 'no-guarantee',
        captureDate: found.captureDate,
        creator: 'Ada Example',
        id: SnapshotIdSchema.make('commons:3'),
        licence: {
          kind: 'cc-by-sa',
        },
        originKey: SnapshotIdSchema.make('commons:3'),
        place: {
          evidence: 'unknown',
        },
        provider: 'commons',
        setting: 'unknown',
        size: {
          height: 3000,
          width: 4000,
        },
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Photo_3.jpg',
        title: 'Photo 3',
      });
      assert.strictEqual(page.licenceMode, 'commercial');
      assert.deepStrictEqual(page.warnings, []);
    });
  });

  it.live('lists a page of twelve snapshots and continues right after the twelfth, so no snapshot is unreachable', () => {
    return Effect.gen(function* () {
      const candidates = yield* recentSnapshots(Array.replicate('cc-by-sa', 15));

      const fixture = yield* snapshotToolStudio({
        details: [],
        search: () => {
          return lastPage(candidates);
        },
      });

      const first = yield* fixture.tool('snapshot_search');
      const cursor = yield* Effect.fromNullishOr(first.nextCursor);

      const second = yield* fixture.tool('snapshot_search', {
        cursor,
      });

      const ids = Array.map([...first.snapshots, ...second.snapshots], (snapshot) => {
        return snapshot.id;
      });

      assert.deepStrictEqual([first.snapshots.length, second.snapshots.length, first.warnings, second.nextCursor], [12, 3, [], undefined]);
      assert.lengthOf(Array.dedupe(ids), 15);
    });
  });

  it.live('refuses a cursor the Snapshot Finder did not issue as invalid input', () => {
    return Effect.gen(function* () {
      const fixture = yield* snapshotToolStudio({
        details: [],
        search: () => {
          return lastPage([]);
        },
      });

      const failure = yield* fixture.toolError('snapshot_search', {
        cursor: 'forged',
      });

      assert.isNotEmpty(failure.message);
    });
  });
});
