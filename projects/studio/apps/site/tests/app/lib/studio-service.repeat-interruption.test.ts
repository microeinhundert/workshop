import { assert, layer } from '@effect/vitest';
import { answerNext } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Deferred, Effect, Fiber } from 'effect';

import { type GroupMembershipRepository, GroupMemberships } from '#src/features/generations/model/group-membership-repository.ts';
import { RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { completed, onlyListedGroup } from '#tests/helpers/application-scenarios.ts';
import { expectSubmissions } from '#tests/helpers/provider-probes.ts';

/**
 * Request ID of the repeat a test asks for.
 */
const REPEAT = RequestIdSchema.make('repeat-1');

/**
 * The submission of the completed generation each test repeats, which the provider has run before the repeat starts.
 */
const SETUP_SUBMISSIONS = 1;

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

layer(applicationLayer, {
  buildPerTest: true,
})('Interrupting a repeat', (it) => {
  it.effect('keeps the repeat in the group it started, unpaid and unknown, when interrupted while it is claimed', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;
      const { ports } = yield* ApplicationFixture;
      const reached = yield* Deferred.make<void>();
      const released = yield* Deferred.make<void>();

      const request = {
        ...ref,
        repeatRequestId: REPEAT,
      };

      const first = yield* app.repeat(request).pipe(Effect.provideService(GroupMemberships, pausedStart(ports.groupMemberships, reached, released)), Effect.forkChild);
      yield* Deferred.await(reached);

      const interruption = yield* Effect.forkChild(Fiber.interrupt(first), {
        startImmediately: true,
      });

      yield* Deferred.succeed(released, undefined);
      yield* Fiber.join(interruption);

      const again = yield* app.repeat(request);
      yield* expectSubmissions(SETUP_SUBMISSIONS);
      assert.strictEqual(again.status, 'Unknown');

      const card = yield* onlyListedGroup(app);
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

      yield* expectSubmissions(SETUP_SUBMISSIONS + 1);
      const again = yield* app.repeat(request);
      yield* expectSubmissions(SETUP_SUBMISSIONS + 1);

      assert.strictEqual(again.requestId, REPEAT);
      assert.strictEqual(again.status, 'Unknown');
    });
  });
});
