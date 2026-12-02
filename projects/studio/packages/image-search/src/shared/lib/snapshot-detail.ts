import { Array, Effect, Option, pipe, String } from 'effect';

import { SnapshotNotFoundError } from '#src/shared/model/snapshot-failures.ts';
import type { SnapshotId } from '#src/shared/model/snapshot-id.ts';
import { SnapshotProviders } from '#src/shared/model/snapshot-provider.ts';

/**
 * The detail of one snapshot, asked of the provider its id names (`commons:`, `openverse:`): a photograph no provider
 * holds fails not found, and a provider that could not answer fails with its own error.
 */
export const snapshotDetail = Effect.fn('SnapshotDetail.snapshotDetail')(function* (id: SnapshotId) {
  const snapshotProviders = yield* SnapshotProviders;

  const provider = Array.findFirst(snapshotProviders.providers, (candidate) => {
    return pipe(id, String.startsWith(`${candidate.name}:`));
  });

  return yield* Option.match(provider, {
    onNone: () => {
      return Effect.fail(
        SnapshotNotFoundError.make({
          id,
          message: `No provider holds photograph ${id}`,
        }),
      );
    },
    onSome: (found) => {
      return found.detail(id);
    },
  });
});
