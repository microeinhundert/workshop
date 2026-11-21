import { layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { Effect, Option } from 'effect';

import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { ApplicationFixture, applicationLayer, detached } from '#tests/helpers/application-fixture.ts';
import { submitted } from '#tests/helpers/application-scenarios.ts';
import { beforeFirstWrite } from '#tests/helpers/write-hooks.ts';

/**
 * Matches the save that records a generation's result as ready.
 */
const isReadySaveOf = (ref: GenerationRef) => {
  return (record: GenerationRecord) => {
    return record.requestId === ref.requestId && record.status === 'Ready';
  };
};

layer(applicationLayer, {
  buildPerTest: true,
})('Generation deletion', (it) => {
  it.effect('keeps a generation deleted when the deletion lands just before a poll saves its result', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* submitted;
      const fixture = yield* ApplicationFixture;

      const deletion = yield* detached((studio) => {
        return studio.deleteGeneration(ref);
      });

      beforeFirstWrite(
        {
          operation: fixture.ports.generations.saves,
          write: fixture.ports.generations.repository.save,
        },
        isReadySaveOf(ref),
        deletion,
      );

      yield* Effect.exit(app.poll(ref));

      const stored = yield* fixture.ports.generations.get(ref);
      assertSome(
        Option.map(stored, (record) => {
          return record.status;
        }),
        'Deleted',
      );
    });
  });
});
