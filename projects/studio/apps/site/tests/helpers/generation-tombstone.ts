import { Effect, Option } from 'effect';

import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { ApplicationFixture } from '#tests/helpers/application-fixture.ts';

/**
 * Whether the stored record of a generation is a deletion tombstone.
 */
export const isTombstone = Effect.fn('isTombstone')(function* (ref: GenerationRef) {
  const applicationFixture = yield* ApplicationFixture;
  const stored = yield* applicationFixture.ports.generations.get(ref);

  return Option.exists(stored, (record) => {
    return record.isDeleted;
  });
});
