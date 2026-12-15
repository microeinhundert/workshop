import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { answerAlways } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Exit, Fiber, Function, Option, Predicate, Queue, Struct } from 'effect';
import { TestClock } from 'effect/testing';

import { MEMBER_DELETION_CONCURRENCY } from '#src/features/generations/lib/generation-deletion.ts';
import { ProviderObservationSchema } from '#src/features/generations/model/provider-outcome.ts';
import { type GenerationRef, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { ApplicationFixture, applicationLayer, detached } from '#tests/helpers/application-fixture.ts';
import { listedCover, memberRef, startedGroup } from '#tests/helpers/application-scenarios.ts';
import { keysUnder } from '#tests/helpers/bucket.ts';
import { expectSubmissions } from '#tests/helpers/provider-probes.ts';
import { afterFirstWrite, beforeFirstWrite } from '#tests/helpers/write-hooks.ts';

/**
 * Storage prefix of the fixture user's result images.
 */
const RESULTS_PREFIX = 'users/alice/results/';

/**
 * Runs an action around the first write of a record, before or after it reaches storage.
 */
type WriteHook = typeof afterFirstWrite;

/**
 * Deletes the group around the claim of its next member, as a concurrent request would: `afterFirstWrite` once the
 * member is claimed but before it is paid for, `beforeFirstWrite` just before the claim reaches storage.
 */
const deleteGroupAroundClaim = Effect.fn('deleteGroupAroundClaim')(function* (ref: GenerationRef, hook: WriteHook) {
  const applicationFixture = yield* ApplicationFixture;

  const deletion = yield* detached((app) => {
    return app.deleteGroup(ref);
  });

  hook(
    {
      operation: applicationFixture.ports.generations.claims,
      write: applicationFixture.ports.generations.repository.claim,
    },
    (record) => {
      return record.status === 'Submitting';
    },
    deletion,
  );
});

/**
 * Makes the provider delete the group during a status check and then report the member as ready, as a late poll
 * would.
 */
const deleteGroupDuringStatusCheck = Effect.fn('deleteGroupDuringStatusCheck')(function* (ref: GenerationRef) {
  const applicationFixture = yield* ApplicationFixture;

  const deletion = yield* detached((app) => {
    return app.deleteGroup(ref);
  });

  answerAlways(
    applicationFixture.generator.poll,
    Function.constant(
      Effect.andThen(
        Effect.orDie(deletion),
        Effect.succeed(
          ProviderObservationSchema.make({
            result: Option.some({
              sample: 'late-result',
            }),
            status: 'Ready',
          }),
        ),
      ),
    ),
  );
});

/**
 * How long the bucket takes to remove one image, on the test clock.
 */
const REMOVAL_TIME = Duration.seconds(20);

/**
 * Makes every removal of an image take `REMOVAL_TIME` of the test clock, and answers the queue that gets one entry
 * for each removal that starts.
 */
const slowRemovals = Effect.fn('slowRemovals')(function* () {
  const applicationFixture = yield* ApplicationFixture;
  const services = yield* Effect.context<never>();
  const started = yield* Queue.unbounded<void>();

  answerAlways(applicationFixture.ports.bucket.deletes, () => {
    Queue.offerUnsafe(started, undefined);

    return Effect.runPromiseWith(services)(Effect.sleep(REMOVAL_TIME));
  });

  return started;
});

/**
 * Starts a group of twelve members, three more than the most that are deleted at once.
 */
const startedGroupOfTwelve = Effect.fn('startedGroupOfTwelve')(function* () {
  const setup = yield* startedGroup(12);

  yield* Effect.forEach(
    Array.range(1, 3),
    () => {
      return setup.app.submitGroup({
        ...setup.ref,
        count: 12,
      });
    },
    {
      discard: true,
    },
  );

  return setup;
});

/**
 * Whether the stored record of a generation is a deletion tombstone.
 */
const isTombstone = Effect.fn('isTombstone')(function* (ref: GenerationRef) {
  const applicationFixture = yield* ApplicationFixture;
  const stored = yield* applicationFixture.ports.generations.get(ref);

  return Option.exists(stored, (record) => {
    return record.isDeleted;
  });
});

/**
 * Storage keys of the fixture user's result images.
 */
const storedResultKeys = ApplicationFixture.useSync((applicationFixture) => {
  return keysUnder(applicationFixture.ports.bucket, RESULTS_PREFIX);
});

layer(applicationLayer, {
  buildPerTest: true,
})('Generation group deletion', (it) => {
  it.effect('removes a whole group from the library', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(4);

      yield* app.deleteGroup(ref);

      const { generations } = yield* app.listGenerations({});
      assert.deepStrictEqual(generations, []);
    });
  });

  it.effect('does not submit the rest of a group request after the group is deleted', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(4);

      yield* app.deleteGroup(ref);
      yield* Effect.exit(
        app.submitGroup({
          ...ref,
          count: 4,
        }),
      );

      yield* expectSubmissions(3);
    });
  });

  it.effect('rechecks the group after claiming a member and before paying for it', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(4);
      yield* deleteGroupAroundClaim(ref, afterFirstWrite);

      yield* Effect.exit(
        app.submitGroup({
          ...ref,
          count: 4,
        }),
      );

      yield* expectSubmissions(3);
    });
  });

  it.effect('leaves no image of a member claimed after its group was deleted', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(4);
      yield* deleteGroupAroundClaim(ref, beforeFirstWrite);

      yield* Effect.exit(
        app.submitGroup({
          ...ref,
          count: 4,
        }),
      );

      const images = yield* app.listImages({});
      assert.deepStrictEqual(images.generations, []);
    });
  });

  it.effect('adds no images to a deleted group', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(4);
      yield* app.deleteGroup(ref);

      const failure = yield* Effect.flip(
        app.addToGroup({
          ...ref,
          additionRequestId: RequestIdSchema.make('more'),
          count: 2,
        }),
      );

      assert.strictEqual(failure._tag, 'NotFoundError');
      yield* expectSubmissions(3);
    });
  });

  it.effect('deletes every member of a group, repeats included', () => {
    return Effect.gen(function* () {
      const { app, group, ref } = yield* startedGroup(1);
      const member = yield* memberRef(group, 0);
      yield* app.repeat({
        ...member,
        repeatRequestId: RequestIdSchema.make('repeat-1'),
      });

      const deletion = yield* app.deleteGroup(ref);

      const repeatDeleted = yield* isTombstone(generationRef(ref.draftId, 'repeat-1'));
      assert.strictEqual(deletion.count, 2);
      assert.isTrue(repeatDeleted);
    });
  });

  it.effect('deletes the members of a group several at a time, taking as long as its rounds of removals', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroupOfTwelve();
      const started = yield* slowRemovals();

      const deleting = yield* Effect.forkChild(app.deleteGroup(ref));
      yield* Queue.takeN(started, MEMBER_DELETION_CONCURRENCY);
      yield* TestClock.adjust(REMOVAL_TIME);
      yield* Queue.takeN(started, 12 - MEMBER_DELETION_CONCURRENCY);
      yield* TestClock.adjust(REMOVAL_TIME);

      const deletion = yield* Fiber.join(deleting);
      assert.strictEqual(deletion.count, 12);
    });
  });

  it.effect('allows retrying a group deletion', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(4);
      yield* app.deleteGroup(ref);

      const retried = yield* app.deleteGroup(ref);

      assert.isTrue(retried.deleted);
    });
  });

  it.effect('removes every saved member image', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(2);
      yield* app.pollGroup({
        ...ref,
        pollCursor: 0,
      });

      yield* app.deleteGroup(ref);

      const resultKeys = yield* storedResultKeys;
      assert.deepStrictEqual(resultKeys, []);
    });
  });

  it.effect('does not let a late poll restore a deleted group member', () => {
    return Effect.gen(function* () {
      const { app, group, ref } = yield* startedGroup(1);
      const member = yield* memberRef(group, 0);
      yield* deleteGroupDuringStatusCheck(ref);

      const polled = yield* Effect.exit(
        app.pollGroup({
          ...ref,
          pollCursor: 0,
        }),
      );

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(polled), Struct.get('_tag')), Option.some('NotFoundError'));
      const tombstoned = yield* isTombstone(member);
      const resultKeys = yield* storedResultKeys;
      assert.isTrue(tombstoned);
      assert.deepStrictEqual(resultKeys, []);
    });
  });

  it.effect('keeps the group when one member is deleted', () => {
    return Effect.gen(function* () {
      const { app, group } = yield* startedGroup(2);
      const member = yield* memberRef(group, 0);

      yield* app.deleteGeneration(member);

      const { generations } = yield* app.listGenerations({});
      assert.lengthOf(generations, 1);
    });
  });

  it.effect('deletes the group along with its last image and names it in the deletion', () => {
    return Effect.gen(function* () {
      const { app, group, ref } = yield* startedGroup(2);
      const first = yield* memberRef(group, 0);
      const last = yield* memberRef(group, 1);
      yield* app.deleteGeneration(first);

      const deletion = yield* app.deleteGeneration(last);

      const isGroupDeleted = yield* isTombstone(ref);
      assert.deepStrictEqual(deletion.emptiedGroup, ref);
      assert.isTrue(isGroupDeleted);
    });
  });

  it.effect('names no group when the deleted image leaves others in it', () => {
    return Effect.gen(function* () {
      const { app, group } = yield* startedGroup(2);
      const member = yield* memberRef(group, 0);

      const deletion = yield* app.deleteGeneration(member);

      assert.isFalse(Predicate.hasProperty(deletion, 'emptiedGroup'));
    });
  });

  it.effect('counts a deleted member in the group’s status', () => {
    return Effect.gen(function* () {
      const { app, group, ref } = yield* startedGroup(2);
      const member = yield* memberRef(group, 0);

      yield* app.deleteGeneration(member);

      const status = yield* app.groupStatus(ref);
      assert.strictEqual(status.counts.deleted, 1);
    });
  });

  it.effect('moves the listed group’s cover when its cover member is deleted', () => {
    return Effect.gen(function* () {
      const { app, group, ref } = yield* startedGroup(2);
      yield* app.pollGroup({
        ...ref,
        pollCursor: 0,
      });
      const member = yield* memberRef(group, 0);
      const remaining = yield* memberRef(group, 1);

      yield* app.deleteGeneration(member);

      const cover = yield* listedCover(app);
      assertSome(cover, remaining.requestId);
    });
  });
});
