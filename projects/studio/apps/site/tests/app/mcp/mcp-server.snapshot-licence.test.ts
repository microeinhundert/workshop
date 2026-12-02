import { assert, describe, it } from '@effect/vitest';
import type { LicenceKind } from '@microeinhundert/studio-image-search/shared/model/licence.ts';
import { Array, Effect, Order, pipe, String } from 'effect';

import { detailUnder, lastPage, recentSnapshots, saveLicenceMode, snapshotToolStudio } from '#tests/helpers/snapshot-tools.ts';

/**
 * The licence kinds of one candidate each: the free ones, the noncommercial one, and the two no mode accepts.
 */
const CANDIDATE_LICENCES: readonly LicenceKind[] = ['cc-by', 'cc-by-nc', 'cc-by-nd', 'unknown'];

/**
 * A fixture whose provider holds one snapshot of each of the {@link CANDIDATE_LICENCES}, commons:1 to commons:4.
 */
const everyLicence = Effect.gen(function* () {
  const candidates = yield* recentSnapshots(CANDIDATE_LICENCES);

  return yield* snapshotToolStudio({
    details: Array.map(CANDIDATE_LICENCES, (licence, index) => {
      return detailUnder(index + 1, licence);
    }),
    search: () => {
      return lastPage(candidates);
    },
  });
});

describe('Licence mode of the snapshot tools', () => {
  it.live('searches under the commercial licence mode unless the person saved another', () => {
    return Effect.gen(function* () {
      const fixture = yield* everyLicence;

      const page = yield* fixture.tool('snapshot_search');

      assert.strictEqual(page.licenceMode, 'commercial');

      assert.deepStrictEqual(
        Array.map(page.snapshots, (snapshot) => {
          return snapshot.id;
        }),
        ['commons:1'],
      );
    });
  });

  it.live('searches under the licence mode the person saved, which adds noncommercial licences and never no-derivatives or unknown ones', () => {
    return Effect.gen(function* () {
      const fixture = yield* everyLicence;
      yield* saveLicenceMode(fixture, 'noncommercial');

      const page = yield* fixture.tool('snapshot_search');

      assert.strictEqual(page.licenceMode, 'noncommercial');

      assert.deepStrictEqual(
        Array.sort(
          Array.map(page.snapshots, (snapshot) => {
            return snapshot.id;
          }),
          Order.String,
        ),
        ['commons:1', 'commons:2'],
      );
    });
  });

  it.live('refuses a licence mode as a parameter of every snapshot tool', () => {
    return Effect.gen(function* () {
      const fixture = yield* everyLicence;
      const draft = yield* fixture.tool('compose_create');

      const search = yield* fixture.toolError('snapshot_search', {
        licenceMode: 'noncommercial',
      });

      const inspect = yield* fixture.toolError('snapshot_inspect', {
        ids: ['commons:2'],
        licenceMode: 'noncommercial',
      });

      const attach = yield* fixture.toolError('compose_attach_snapshot', {
        draftId: draft.id,
        licenceMode: 'noncommercial',
        snapshotId: 'commons:2',
      });

      assert.deepStrictEqual(
        Array.map([search, inspect, attach], (refusal) => {
          return pipe(refusal.message, String.includes('licenceMode'));
        }),
        [true, true, true],
      );
    });
  });

  it.live('attaches under the commercial licence mode only snapshots whose licence allows commercial use', () => {
    return Effect.gen(function* () {
      const fixture = yield* everyLicence;
      const draft = yield* fixture.tool('compose_create');

      const refused = yield* fixture.toolError('compose_attach_snapshot', {
        draftId: draft.id,
        snapshotId: 'commons:2',
      });

      const state = yield* fixture.tool('compose_draft_state', {
        draftId: draft.id,
      });

      assert.include(refused.message, 'licence does not permit the use you chose');
      assert.isUndefined(state.scene);
    });
  });

  it.live('attaches under the licence mode the person saved, not a default', () => {
    return Effect.gen(function* () {
      const fixture = yield* everyLicence;
      yield* saveLicenceMode(fixture, 'noncommercial');
      const draft = yield* fixture.tool('compose_create');

      const attached = yield* fixture.tool('compose_attach_snapshot', {
        draftId: draft.id,
        snapshotId: 'commons:2',
      });

      assert.strictEqual(attached.scene?.provenance?.licence.kind, 'cc-by-nc');
    });
  });

  it.live('never attaches a no-derivatives or unknown licence, whatever mode the person saved', () => {
    return Effect.gen(function* () {
      const fixture = yield* everyLicence;
      yield* saveLicenceMode(fixture, 'noncommercial');
      const draft = yield* fixture.tool('compose_create');

      const refusals = yield* Effect.forEach(
        ['commons:3', 'commons:4'],
        (snapshotId) => {
          return fixture.toolError('compose_attach_snapshot', {
            draftId: draft.id,
            snapshotId,
          });
        },
        {
          concurrency: 1,
        },
      );

      const state = yield* fixture.tool('compose_draft_state', {
        draftId: draft.id,
      });

      assert.lengthOf(refusals, 2);
      assert.isUndefined(state.scene);
    });
  });
});
