import { assert, layer } from '@effect/vitest';
import { structuredLogs } from '@microeinhundert/test-kit/features/logs/lib/structured-logs.ts';
import { answerAlways } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Effect, ErrorReporter, Layer, Predicate } from 'effect';
import { TestConsole } from 'effect/testing';

import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { prepared } from '#tests/helpers/application-scenarios.ts';

/**
 * An error reporter that writes one `defect_reported` line to the test console for each cause it is handed.
 */
const loggingReporter = ErrorReporter.layer([
  ErrorReporter.make(({ fiber }) => {
    Effect.runSyncWith(fiber.context)(Effect.logError('defect_reported'));
  }),
]);

layer(Layer.mergeAll(applicationLayer, structuredLogs, loggingReporter), {
  buildPerTest: true,
})('Defects of the provider call', (it) => {
  it.effect('reports a provider defect to the error reporters while recording the generation as uncertain', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;

      answerAlways(applicationFixture.generator.submit, () => {
        return Effect.die(new TypeError('Provider defect'));
      });

      const { app, ref } = yield* prepared;

      yield* app.generate(ref);

      const lines = yield* TestConsole.logLines;

      const reported = Array.filter(lines, (line) => {
        return Predicate.hasProperty(line, 'message') && line.message === 'defect_reported';
      });

      assert.lengthOf(reported, 1);
    });
  });
});
