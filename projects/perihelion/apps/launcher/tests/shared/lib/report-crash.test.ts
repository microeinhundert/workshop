import { assert, describe, it } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { Array, Cause, Effect, ErrorReporter, Ref } from 'effect';

import { StageEnded } from '#src/features/playback/model/playback-failures.ts';
import { reportCrash } from '#src/shared/lib/report-crash.ts';

/**
 * Runs an effect that crashes as the Launcher's background work does: gives the messages of what was reported.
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

describe('reportCrash', () => {
  it.effect('reports a crash that came after an expected failure without that failure', () => {
    return Effect.gen(function* () {
      const reported = yield* reportedOf(Effect.ensuring(Effect.fail(StageEnded.make({})), Effect.die(new Error('a lamp burst'))));

      assert.deepStrictEqual(reported, ['a lamp burst']);
    });
  });

  it.effect('reports a failure that was made a crash', () => {
    return Effect.gen(function* () {
      const reported = yield* reportedOf(Effect.orDie(Effect.fail(StageEnded.make({}))));

      assert.lengthOf(reported, 1);
    });
  });

  it.effect('reports every crash of several', () => {
    return Effect.gen(function* () {
      const reported = yield* reportedOf(Effect.ensuring(Effect.die(new Error('a lamp burst')), Effect.die(new Error('a wire broke'))));

      assert.deepStrictEqual(reported, ['a lamp burst', 'a wire broke']);
    });
  });
});
