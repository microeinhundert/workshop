import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { answerNext, recordedCalls } from '@microeinhundert/test-kit';
import { Array, Effect, Option, PubSub } from 'effect';

import { GenerationEvents, GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import { ProviderObservationSchema } from '#src/features/generations/model/provider-outcome.ts';
import { ApplicationFixture, applicationLayer, detached } from '#tests/helpers/application-fixture.ts';
import { submitted } from '#tests/helpers/application-scenarios.ts';
import { checkGeneration } from '#tests/helpers/generation-checks.ts';
import { isReadyRecord } from '#tests/helpers/ready-record.ts';
import { beforeFirstWrite } from '#tests/helpers/write-hooks.ts';

/**
 * The answer of a provider that is still generating the image.
 */
const stillGenerating = () => {
  return Effect.succeed(
    ProviderObservationSchema.make({
      status: 'Generating',
    }),
  );
};

/**
 * The answer of a provider that failed the job.
 */
const providerFailure = () => {
  return Effect.succeed(
    ProviderObservationSchema.make({
      status: 'Failed',
    }),
  );
};

/**
 * How many results were announced as completed since the subscription was taken.
 */
const completions = Effect.fn('completions')(function* (subscription: PubSub.Subscription<typeof GenerationEventSchema.Type>) {
  const events = yield* PubSub.takeUpTo(subscription, 10);

  return Array.length(Array.filter(events, GenerationEventSchema.isAnyOf(['GenerationCompleted'])));
});

/**
 * Matches the save of progress the provider reported.
 */
const isProgress = (record: GenerationRecord) => {
  return record.status === 'Generating';
};

layer(applicationLayer, {
  buildPerTest: true,
})('A check that saves after another check of the same generation', (it) => {
  it.effect('keeps a result another check stored while progress was being saved, and answers with it', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      const generationEvents = yield* GenerationEvents;
      const subscription = yield* generationEvents.subscribe;
      answerNext(applicationFixture.generator.poll, stillGenerating);

      const concurrentCheck = yield* detached((studio) => {
        return checkGeneration(studio, ref);
      });

      beforeFirstWrite(
        {
          operation: applicationFixture.ports.generations.saves,
          write: applicationFixture.ports.generations.repository.save,
        },
        isProgress,
        concurrentCheck,
      );

      const checked = yield* checkGeneration(app, ref);

      const stored = yield* applicationFixture.ports.generations.get(ref);
      assert.strictEqual(checked.status, 'Ready');
      assertSome(
        Option.map(stored, (record) => {
          return record.status;
        }),
        'Ready',
      );
      const announced = yield* completions(subscription);
      assert.lengthOf(recordedCalls(applicationFixture.generator.download), 1);
      assert.strictEqual(announced, 1);
    });
  });

  it.effect('announces the result once when two checks download it side by side', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      const generationEvents = yield* GenerationEvents;
      const subscription = yield* generationEvents.subscribe;

      const concurrentCheck = yield* detached((studio) => {
        return checkGeneration(studio, ref);
      });

      beforeFirstWrite(
        {
          operation: applicationFixture.ports.generations.saves,
          write: applicationFixture.ports.generations.repository.save,
        },
        isReadyRecord,
        concurrentCheck,
      );

      const checked = yield* checkGeneration(app, ref);
      const announced = yield* completions(subscription);

      assert.strictEqual(checked.status, 'Ready');
      assert.strictEqual(announced, 1);
    });
  });

  it.effect('keeps a failure another check recorded while progress was being saved, and answers with it', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      answerNext(applicationFixture.generator.poll, stillGenerating);
      answerNext(applicationFixture.generator.poll, providerFailure);

      const concurrentCheck = yield* detached((studio) => {
        return checkGeneration(studio, ref);
      });

      beforeFirstWrite(
        {
          operation: applicationFixture.ports.generations.saves,
          write: applicationFixture.ports.generations.repository.save,
        },
        isProgress,
        concurrentCheck,
      );

      const checked = yield* checkGeneration(app, ref);

      const stored = yield* applicationFixture.ports.generations.get(ref);
      assert.strictEqual(checked.status, 'Failed');
      assertSome(
        Option.map(stored, (record) => {
          return record.status;
        }),
        'Failed',
      );
    });
  });

  it.effect('keeps the result it downloaded when another check recorded a failure meanwhile, and answers with the result', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;

      const concurrentCheck = yield* detached((studio) => {
        return checkGeneration(studio, ref);
      });

      beforeFirstWrite(
        {
          operation: applicationFixture.ports.generations.saves,
          write: applicationFixture.ports.generations.repository.save,
        },
        isReadyRecord,
        Effect.suspend(() => {
          answerNext(applicationFixture.generator.poll, providerFailure);

          return concurrentCheck;
        }),
      );

      const checked = yield* checkGeneration(app, ref);

      const stored = yield* applicationFixture.ports.generations.get(ref);
      const original = yield* applicationFixture.ports.results.head(ref);
      assert.strictEqual(checked.status, 'Ready');
      assertSome(
        Option.map(stored, (record) => {
          return record.status;
        }),
        'Ready',
      );
      assert.isTrue(Option.isSome(original));
    });
  });
});
