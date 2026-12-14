import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { answerAlways, answerNext, recordedCalls } from '@microeinhundert/test-kit';
import { Duration, Effect, Option } from 'effect';
import { TestClock } from 'effect/testing';

import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { BflError, BflResultExpired } from '#src/shared/model/bfl-failures.ts';
import { RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { ApplicationFixture, applicationLayer, detached } from '#tests/helpers/application-fixture.ts';
import { submitted } from '#tests/helpers/application-scenarios.ts';
import { checkGeneration } from '#tests/helpers/generation-checks.ts';
import { expectSubmissions } from '#tests/helpers/provider-probes.ts';
import { beforeFirstWrite } from '#tests/helpers/write-hooks.ts';

/**
 * Download of a result whose delivery URL expired.
 */
const expiredDownload = () => {
  return Effect.fail(
    BflError.make({
      message: 'The delivery URL expired',
      reason: BflResultExpired.make(),
    }),
  );
};

/**
 * Matches the save that records a generation as rejected.
 */
const isRejection = (record: GenerationRecord) => {
  return record.status === 'Rejected';
};

layer(applicationLayer, {
  buildPerTest: true,
})('Results that expired before they were saved', (it) => {
  it.effect('records the generation as rejected with a message that the result expired', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      answerAlways(applicationFixture.generator.download, expiredDownload);

      yield* checkGeneration(app, ref);

      const stored = yield* applicationFixture.ports.generations.get(ref);
      const recorded = yield* Effect.fromOption(stored);
      assert.instanceOf(recorded, Generation);
      assert.strictEqual(recorded.status, 'Rejected');
      assert.include(recorded.message ?? '', 'The result expired before it could be saved');
      assert.include(recorded.message ?? '', 'nothing more will be charged');
      assertSome(recorded.error, recorded.message);
    });
  });

  it.effect('releases the draft, so a new request submits again', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      answerNext(applicationFixture.generator.download, expiredDownload);
      yield* checkGeneration(app, ref);

      yield* app.generate({
        ...ref,
        requestId: RequestIdSchema.make('second-attempt'),
      });

      yield* expectSubmissions(2);
    });
  });

  it.effect('judges a refused download by the age of the generation on the clock', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      yield* TestClock.adjust(Duration.minutes(3));

      yield* checkGeneration(app, ref);

      const [call] = recordedCalls(applicationFixture.generator.download);
      assert.deepStrictEqual(call?.[1], Duration.minutes(3));
    });
  });

  it.effect('does not ask BFL again about a generation already recorded as expired', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      answerNext(applicationFixture.generator.download, expiredDownload);
      yield* checkGeneration(app, ref);

      const polled = yield* checkGeneration(app, ref);

      assert.strictEqual(polled.status, 'Rejected');
      assert.lengthOf(recordedCalls(applicationFixture.generator.poll), 1);
    });
  });

  it.effect('keeps a result another poll stored while the expiry was being recorded', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      answerNext(applicationFixture.generator.download, expiredDownload);

      const concurrentPoll = yield* detached((studio) => {
        return checkGeneration(studio, ref);
      });

      beforeFirstWrite(
        {
          operation: applicationFixture.ports.generations.saves,
          write: applicationFixture.ports.generations.repository.save,
        },
        isRejection,
        concurrentPoll,
      );

      const polled = yield* checkGeneration(app, ref);

      const stored = yield* applicationFixture.ports.generations.get(ref);
      assert.strictEqual(polled.status, 'Ready');
      assertSome(
        Option.map(stored, (record) => {
          return record.status;
        }),
        'Ready',
      );
    });
  });
});
