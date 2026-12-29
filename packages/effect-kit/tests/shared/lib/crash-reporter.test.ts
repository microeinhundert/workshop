import { assert, describe, it } from '@effect/vitest';
import { Array, Cause, Effect, ErrorReporter, Ref, Schema } from 'effect';

import { crashReporterFor } from '#src/shared/lib/crash-reporter.ts';
import { provideBuilt } from '#src/shared/lib/provide-built.ts';
import { ServiceRefused, StepFailed } from '#tests/helpers/stand-in-failures.ts';

/**
 * Reports a crash of work that may end with `StepFailed`.
 */
const reportCrash = crashReporterFor(Schema.is(StepFailed));

/**
 * The failure the work may end with.
 */
const stepFailed = () => {
  return StepFailed.make({
    message: 'the step failed',
  });
};

/**
 * Runs an effect that crashes as background work does: gives the messages of what was reported.
 */
const reportedOf = Effect.fnUntraced(function* <Failure>(effect: Effect.Effect<void, Failure>) {
  const messages = yield* Ref.make<readonly string[]>([]);
  const services = yield* Effect.context();

  const reporter = ErrorReporter.make(({ error }) => {
    Effect.runSyncWith(services)(Ref.update(messages, Array.append(error.message)));
  });

  yield* effect.pipe(Effect.tapCauseIf(Cause.hasDies, reportCrash), Effect.exit, provideBuilt(ErrorReporter.layer([reporter])));

  return yield* Ref.get(messages);
});

describe('crashReporterFor', () => {
  it.effect('reports a crash that came after an expected failure without that failure', () => {
    return Effect.gen(function* () {
      const reported = yield* reportedOf(Effect.ensuring(Effect.failSync(stepFailed), Effect.die(new Error('a lamp burst'))));

      assert.deepStrictEqual(reported, ['a lamp burst']);
    });
  });

  it.effect('reports a failure that was made a crash', () => {
    return Effect.gen(function* () {
      const reported = yield* reportedOf(Effect.orDie(Effect.failSync(stepFailed)));

      assert.lengthOf(reported, 1);
    });
  });

  it.effect('reports a failure nobody expects that was made a crash, and the crash after it', () => {
    return Effect.gen(function* () {
      const refused = ServiceRefused.make({
        message: 'the service refused',
        status: 503,
      });

      const reported = yield* reportedOf(refused.pipe(Effect.orDie, Effect.ensuring(Effect.die(new Error('a lamp burst')))));

      assert.lengthOf(reported, 2);
    });
  });

  it.effect('reports every crash of several', () => {
    return Effect.gen(function* () {
      const reported = yield* reportedOf(Effect.ensuring(Effect.die(new Error('a lamp burst')), Effect.die(new Error('a wire broke'))));

      assert.deepStrictEqual(reported, ['a lamp burst', 'a wire broke']);
    });
  });
});
