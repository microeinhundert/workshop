import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { answerNext } from '@microeinhundert/test-kit';
import { Array, Context, Deferred, Effect, Fiber, Layer, Option, PubSub } from 'effect';
import { TestClock } from 'effect/testing';

import { DraftAccess } from '#src/features/drafts/lib/draft-access.ts';
import { deleteOperation } from '#src/features/generations/lib/generation-deletion.ts';
import { GenerationEvents, GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import { DELETION_TIMEOUT } from '#src/shared/model/deletion-windows.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { ApplicationFixture, applicationLayer, detached } from '#tests/helpers/application-fixture.ts';
import { prepared, submitted } from '#tests/helpers/application-scenarios.ts';
import { endedWithin } from '#tests/helpers/bounded-waits.ts';
import { checkGeneration } from '#tests/helpers/generation-checks.ts';
import { beforeFirstWrite } from '#tests/helpers/write-hooks.ts';

/**
 * Matches the save that records a generation's result as ready.
 */
const isReadySaveOf = (ref: GenerationRef) => {
  return (record: GenerationRecord) => {
    return record.requestId === ref.requestId && record.status === 'Ready';
  };
};

/**
 * Matches the save that tombstones a generation.
 */
const isDeletionOf = (ref: GenerationRef) => {
  return (record: GenerationRecord) => {
    return record.requestId === ref.requestId && record.isDeleted;
  };
};

/**
 * Matches the save that records a generation's accepted submission.
 */
const isLiveSaveOf = (ref: GenerationRef) => {
  return (record: GenerationRecord) => {
    return record.requestId === ref.requestId && !record.isDeleted;
  };
};

/**
 * A bucket delete that reports its start and never answers.
 */
const hangingDelete = Effect.fn('hangingDelete')(function* (entered: Deferred.Deferred<void>) {
  const services = yield* Effect.context();

  return () => {
    return Effect.runPromiseWith(services)(Deferred.succeed(entered, undefined).pipe(Effect.andThen(Effect.never)));
  };
});

/**
 * Holds the next save of a record until the test releases it, and reports when that save has started.
 */
const holdingNextSave = Effect.fn('holdingNextSave')(function* () {
  const applicationFixture = yield* ApplicationFixture;
  const entered = yield* Deferred.make<void>();
  const released = yield* Deferred.make<void>();

  answerNext(applicationFixture.ports.generations.saves, (record) => {
    return Deferred.succeed(entered, undefined).pipe(Effect.andThen(Deferred.await(released)), Effect.andThen(applicationFixture.ports.generations.repository.save(record)));
  });

  return {
    entered,
    released,
  };
});

layer(applicationLayer, {
  buildPerTest: true,
})('Generation deletion', (it) => {
  it.effect('keeps a generation deleted when the deletion lands just before a poll saves its result', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* submitted;
      const applicationFixture = yield* ApplicationFixture;

      const deletion = yield* detached((studio) => {
        return studio.deleteGeneration(ref);
      });

      beforeFirstWrite(
        {
          operation: applicationFixture.ports.generations.saves,
          write: applicationFixture.ports.generations.repository.save,
        },
        isReadySaveOf(ref),
        deletion,
      );

      yield* Effect.exit(checkGeneration(app, ref));

      const stored = yield* applicationFixture.ports.generations.get(ref);
      assertSome(
        Option.map(stored, (record) => {
          return record.status;
        }),
        'Deleted',
      );
    });
  });

  it.effect('announces a generation deleted by two requests at once a single time', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* submitted;
      const applicationFixture = yield* ApplicationFixture;
      const generationEvents = yield* GenerationEvents;
      const subscription = yield* generationEvents.subscribe;

      const concurrentDeletion = yield* detached((studio) => {
        return studio.deleteGeneration(ref);
      });

      beforeFirstWrite(
        {
          operation: applicationFixture.ports.generations.saves,
          write: applicationFixture.ports.generations.repository.save,
        },
        isDeletionOf(ref),
        concurrentDeletion,
      );

      yield* app.deleteGeneration(ref);

      const events = yield* PubSub.takeUpTo(subscription, 10);
      assert.lengthOf(Array.filter(events, GenerationEventSchema.isAnyOf(['GenerationDeleted'])), 1);
    });
  });

  it.effect('answers the deleted generation when the deletion lands while its submission is in flight', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* prepared;
      const applicationFixture = yield* ApplicationFixture;

      const deletion = yield* detached((studio) => {
        return studio.deleteGeneration(ref);
      });

      beforeFirstWrite(
        {
          operation: applicationFixture.ports.generations.saves,
          write: applicationFixture.ports.generations.repository.save,
        },
        isLiveSaveOf(ref),
        deletion,
      );

      const response = yield* app.generate(ref);

      assert.strictEqual(response.status, 'Deleted');
    });
  });

  it.effect('announces a deleted generation although removing its image failed', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* submitted;
      const applicationFixture = yield* ApplicationFixture;
      const generationEvents = yield* GenerationEvents;
      const subscription = yield* generationEvents.subscribe;
      answerNext(applicationFixture.ports.bucket.deletes, () => {
        return Promise.reject(new Error('The bucket could not delete the image'));
      });

      const failure = yield* Effect.flip(app.deleteGeneration(ref));

      const events = yield* PubSub.takeUpTo(subscription, 10);
      assert.strictEqual(failure._tag, 'OperationError');
      assert.lengthOf(Array.filter(events, GenerationEventSchema.isAnyOf(['GenerationDeleted'])), 1);
    });
  });

  it.effect('finishes a deletion whose request is interrupted while its tombstone is being saved', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* submitted;
      const applicationFixture = yield* ApplicationFixture;
      const generationEvents = yield* GenerationEvents;
      const subscription = yield* generationEvents.subscribe;
      const { entered, released } = yield* holdingNextSave();

      const deleting = yield* Effect.forkChild(app.deleteGeneration(ref));
      yield* Deferred.await(entered);

      const interrupting = yield* Effect.forkChild(Fiber.interrupt(deleting), {
        startImmediately: true,
      });

      yield* Deferred.succeed(released, undefined);
      yield* Fiber.join(interrupting);

      const events = yield* PubSub.takeUpTo(subscription, 10);
      const original = yield* applicationFixture.ports.results.head(ref);
      assert.lengthOf(Array.filter(events, GenerationEventSchema.isAnyOf(['GenerationDeleted'])), 1);
      assert.isTrue(Option.isNone(original));
    });
  });

  it.effect('finishes the deletion of the generation module, called without the facade, whose request is interrupted while its tombstone is being saved', () => {
    return Effect.gen(function* () {
      const { ref } = yield* submitted;
      const applicationFixture = yield* ApplicationFixture;
      const generationEvents = yield* GenerationEvents;
      const subscription = yield* generationEvents.subscribe;
      const draftServices = yield* Layer.build(DraftAccess.layer);
      const draftAccess = Context.get(draftServices, DraftAccess);
      const { entered, released } = yield* holdingNextSave();

      const deleting = yield* Effect.forkChild(
        deleteOperation({
          draftAccess,
          events: generationEvents,
        })(ref),
      );

      yield* Deferred.await(entered);

      const interrupting = yield* Effect.forkChild(Fiber.interrupt(deleting), {
        startImmediately: true,
      });

      yield* Deferred.succeed(released, undefined);
      yield* Fiber.join(interrupting);

      const events = yield* PubSub.takeUpTo(subscription, 10);
      const original = yield* applicationFixture.ports.results.head(ref);
      assert.lengthOf(Array.filter(events, GenerationEventSchema.isAnyOf(['GenerationDeleted'])), 1);
      assert.isTrue(Option.isNone(original));
    });
  });

  it.effect('announces a deletion whose tombstone takes longer to save than the deletion timeout', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* submitted;
      const generationEvents = yield* GenerationEvents;
      const subscription = yield* generationEvents.subscribe;
      const { entered, released } = yield* holdingNextSave();

      const deleting = yield* Effect.forkChild(app.deleteGeneration(ref));
      yield* Deferred.await(entered);
      yield* TestClock.adjust(DELETION_TIMEOUT);
      yield* Deferred.succeed(released, undefined);

      const ended = yield* endedWithin(deleting);
      assert.isTrue(Option.isSome(ended));
      const deletion = yield* Fiber.join(deleting);

      const events = yield* PubSub.takeUpTo(subscription, 10);
      assert.isTrue(deletion.deleted);
      assert.lengthOf(Array.filter(events, GenerationEventSchema.isAnyOf(['GenerationDeleted'])), 1);
    });
  });

  it.effect('fails a deletion whose storage does not answer within the deletion timeout', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* submitted;
      const applicationFixture = yield* ApplicationFixture;
      const entered = yield* Deferred.make<void>();

      const hanging = yield* hangingDelete(entered);

      answerNext(applicationFixture.ports.bucket.deletes, hanging);

      const deleting = yield* app.deleteGeneration(ref).pipe(Effect.flip, Effect.forkChild);
      yield* Deferred.await(entered);
      yield* TestClock.adjust(DELETION_TIMEOUT);

      const ended = yield* endedWithin(deleting);
      assert.isTrue(Option.isSome(ended));
      const failure = yield* Fiber.join(deleting);
      assert.strictEqual(failure._tag, 'OperationError');
    });
  });
});
