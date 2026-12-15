import { assert, layer } from '@effect/vitest';
import { answerNext, recordedCalls } from '@microeinhundert/test-kit';
import { Array, Effect, PubSub } from 'effect';

import { GenerationEvents, GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { memberRef, startedGroup } from '#tests/helpers/application-scenarios.ts';

layer(applicationLayer, {
  buildPerTest: true,
})('Deleting a group member whose tombstone is not saved', (it) => {
  it.effect('leaves the summary and the progress of its group alone', () => {
    return Effect.gen(function* () {
      const { app, group } = yield* startedGroup(2);
      const { ports } = yield* ApplicationFixture;
      const generationEvents = yield* GenerationEvents;
      const member = yield* memberRef(group, 0);
      const subscription = yield* generationEvents.subscribe;
      const savesBefore = recordedCalls(ports.generations.saves).length;
      answerNext(ports.generations.saves, () => {
        return Effect.fail(
          OperationError.make({
            message: 'Storage unavailable',
          }),
        );
      });

      const failure = yield* Effect.flip(app.deleteGeneration(member));

      const events = yield* PubSub.takeUpTo(subscription, 10);
      assert.strictEqual(failure._tag, 'OperationError');
      assert.strictEqual(recordedCalls(ports.generations.saves).length - savesBefore, 1);
      assert.lengthOf(Array.filter(events, GenerationEventSchema.isAnyOf(['GroupProgressed'])), 0);
    });
  });
});
