import { assert, layer } from '@effect/vitest';
import { firstOf } from '@studio/test-kit/shared/lib/first-of.ts';
import { answerNext } from '@studio/test-kit/shared/lib/scripted-operation.ts';
import { Deferred, Effect, Fiber, MutableRef, Number } from 'effect';

import { type GroupMembershipRepository, GroupMemberships } from '#src/features/generations/model/group-membership-repository.ts';
import { RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { completed } from '#tests/helpers/application-scenarios.ts';
import type { Ports } from '#tests/helpers/in-memory-ports.ts';
import { expectSubmissions } from '#tests/helpers/provider-probes.ts';

/**
 * Request ID of the repeat a test asks for.
 */
const REPEAT = RequestIdSchema.make('repeat-1');

/**
 * Group memberships whose group start waits to be released, after reporting that it was reached.
 */
const pausedStart = (memberships: GroupMembershipRepository, reached: Deferred.Deferred<void>, released: Deferred.Deferred<void>) => {
  return GroupMemberships.of({
    groupOf: (ref) => {
      return memberships.groupOf(ref);
    },
    members: (group) => {
      return memberships.members(group);
    },
    start: (original, group, member) => {
      return Deferred.succeed(reached, undefined).pipe(Effect.andThen(Deferred.await(released)), Effect.andThen(memberships.start(original, group, member)));
    },
  });
};

/**
 * A provider submission that counts each time it is run, then answers as the provider usually does.
 */
const countingSubmission = (paid: MutableRef.MutableRef<number>, usual: Ports['generator']['submit']['run']) => {
  return (...parameters: Parameters<typeof usual>) => {
    return Effect.suspend(() => {
      MutableRef.update(paid, Number.increment);

      return usual(...parameters);
    });
  };
};

layer(applicationLayer, {
  buildPerTest: true,
})('Interrupting a repeat', (it) => {
  it.effect('keeps the repeat in the group it started, unpaid and unknown, when interrupted while it is claimed', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;
      const { generator, ports } = yield* ApplicationFixture;
      const paid = MutableRef.make(0);
      const reached = yield* Deferred.make<void>();
      const released = yield* Deferred.make<void>();

      const request = {
        ...ref,
        repeatRequestId: REPEAT,
      };

      const usual = MutableRef.get(generator.submit.usualAnswer);

      answerNext(generator.submit, countingSubmission(paid, usual));

      const first = yield* app.repeat(request).pipe(Effect.provideService(GroupMemberships, pausedStart(ports.groupMemberships, reached, released)), Effect.forkChild);
      yield* Deferred.await(reached);

      const interruption = yield* Effect.forkChild(Fiber.interrupt(first), {
        startImmediately: true,
      });

      yield* Deferred.succeed(released, undefined);
      yield* Fiber.join(interruption);

      const again = yield* app.repeat(request);
      assert.strictEqual(MutableRef.get(paid), 0);
      assert.strictEqual(again.status, 'Unknown');

      const { generations } = yield* app.listGenerations({});
      const card = yield* firstOf(generations);
      assert.lengthOf(generations, 1);
      assert.deepInclude(card, {
        count: 2,
        kind: 'group',
      });
      assert.strictEqual(card.requestId, again.groupId);
    });
  });

  it.effect('pays once for a repeat interrupted during the provider call, and not again when it is repeated', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;
      const { generator } = yield* ApplicationFixture;
      const entered = yield* Deferred.make<void>();
      const cancelled = yield* Deferred.make<void>();

      const request = {
        ...ref,
        repeatRequestId: REPEAT,
      };

      answerNext(generator.submit, () => {
        return Deferred.succeed(entered, undefined).pipe(Effect.andThen(Effect.never), Effect.ensuring(Deferred.succeed(cancelled, undefined)));
      });

      const first = yield* app.repeat(request).pipe(Effect.forkChild);
      yield* Deferred.await(entered);
      const interruption = yield* first.pipe(Fiber.interrupt, Effect.forkChild);
      yield* Deferred.await(cancelled);
      yield* Fiber.join(interruption);

      yield* expectSubmissions(2);
      const again = yield* app.repeat(request);
      yield* expectSubmissions(2);

      assert.strictEqual(again.requestId, REPEAT);
      assert.strictEqual(again.status, 'Unknown');
    });
  });
});
