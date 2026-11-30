import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { snapshotDetail } from '#src/shared/lib/snapshot-detail.ts';
import { SnapshotIdSchema } from '#src/shared/model/snapshot-id.ts';
import { failureLabel } from '#tests/helpers/failure-label.ts';
import { providerAnswering, withProviders } from '#tests/helpers/snapshot-providers.ts';
import { openverseIdOf, snapshotWith } from '#tests/helpers/snapshots.ts';

describe('Snapshot detail', () => {
  it.effect('asks the provider the id names, and none of the others', () => {
    return Effect.gen(function* () {
      const commons = yield* providerAnswering([], Option.none());

      const openverse = yield* providerAnswering([], Option.none(), {
        name: 'openverse',
      });

      const id = openverseIdOf(7);

      const failure = yield* snapshotDetail(id).pipe(withProviders(commons.provider, openverse.provider), Effect.flip);

      assert.strictEqual(failureLabel(failure), 'SnapshotNotFoundError: openverse holds no photograph');
    });
  });

  it.effect('fails not found, naming the id, when no provider is named by it', () => {
    return Effect.gen(function* () {
      const commons = yield* providerAnswering([], Option.none());
      const id = openverseIdOf(7);

      const failure = yield* snapshotDetail(id).pipe(withProviders(commons.provider), Effect.flip);

      assert.strictEqual(failureLabel(failure), `SnapshotNotFoundError: No provider holds photograph ${id}`);
    });
  });

  it.effect('routes a Commons id to the Commons provider', () => {
    return Effect.gen(function* () {
      const commons = yield* providerAnswering([], Option.none());

      const openverse = yield* providerAnswering([], Option.none(), {
        name: 'openverse',
      });

      const id = SnapshotIdSchema.make(snapshotWith(5).id);

      const failure = yield* snapshotDetail(id).pipe(withProviders(openverse.provider, commons.provider), Effect.flip);

      assert.strictEqual(failureLabel(failure), 'SnapshotNotFoundError: commons holds no photograph');
    });
  });
});
