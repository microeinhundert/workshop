import { assert, layer } from '@effect/vitest';
import { answerNext, structuredLogs } from '@microeinhundert/test-kit';
import { Array, Effect, Layer, Predicate } from 'effect';
import { TestConsole } from 'effect/testing';

import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { startedGroup } from '#tests/helpers/application-scenarios.ts';

/**
 * The `group_member_deletions_failed` lines the test console holds.
 */
const droppedFailures = Effect.gen(function* () {
  const lines = yield* TestConsole.logLines;

  return Array.filter(lines, (line) => {
    return Predicate.hasProperty(line, 'message') && line.message === 'group_member_deletions_failed';
  });
});

layer(Layer.merge(applicationLayer, structuredLogs), {
  buildPerTest: true,
})('Deleting a group whose members fail to delete', (it) => {
  it.effect('fails with one failure and logs the other failed members once', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(3);
      const { ports } = yield* ApplicationFixture;

      Array.forEach(Array.range(1, 2), () => {
        answerNext(ports.bucket.deletes, () => {
          return Promise.reject(new TypeError('Storage unavailable'));
        });
      });

      const failure = yield* Effect.flip(app.deleteGroup(ref));

      const logged = yield* droppedFailures;
      assert.strictEqual(failure._tag, 'OperationError');
      assert.strictEqual(logged.length, 1);
      assert.deepNestedInclude(logged[0], {
        'annotations.failures': ['Studio could not complete this operation'],
      });
    });
  });

  it.effect('logs nothing when a single member fails', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(3);
      const { ports } = yield* ApplicationFixture;
      answerNext(ports.bucket.deletes, () => {
        return Promise.reject(new TypeError('Storage unavailable'));
      });

      yield* Effect.flip(app.deleteGroup(ref));

      const logged = yield* droppedFailures;
      assert.strictEqual(logged.length, 0);
    });
  });
});
