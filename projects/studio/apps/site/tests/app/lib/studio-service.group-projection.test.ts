import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import { type GenerationRecord, isSingleGeneration } from '#src/features/generations/model/generation-record.ts';
import { ApplicationFixture, applicationLayer, detached } from '#tests/helpers/application-fixture.ts';
import { memberRef, startedGroup } from '#tests/helpers/application-scenarios.ts';
import { beforeFirstWrite } from '#tests/helpers/write-hooks.ts';

/**
 * Matches the save of a group's summary.
 */
const isSummary = (record: GenerationRecord) => {
  return !isSingleGeneration(record) && !record.isDeleted;
};

layer(applicationLayer, {
  buildPerTest: true,
})('The saved summary of a generation group', (it) => {
  it.effect('saves the summary again when a member changed while it was being saved', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, group, ref } = yield* startedGroup(2);
      const first = yield* memberRef(group, 0);

      const concurrentDeletion = yield* detached((studio) => {
        return studio.deleteGeneration(first);
      });

      beforeFirstWrite(
        {
          operation: applicationFixture.ports.generations.saves,
          write: applicationFixture.ports.generations.repository.save,
        },
        isSummary,
        concurrentDeletion,
      );

      yield* app.pollGroup({
        ...ref,
        pollCursor: 0,
      });

      const stored = yield* Effect.flatMap(applicationFixture.ports.generations.get(ref), Effect.fromOption);
      const members = yield* applicationFixture.ports.groupMemberships.members(ref);
      assert.instanceOf(stored, GenerationGroup);
      assert.deepStrictEqual(stored.projection, stored.observe(members).projection);
    });
  });
});
