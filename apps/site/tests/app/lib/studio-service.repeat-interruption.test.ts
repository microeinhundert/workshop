import { assert, layer } from '@effect/vitest';
import { firstOf } from '@studio/test-kit/shared/lib/first-of.ts';
import { Deferred, Effect, Fiber } from 'effect';

import { type GroupMembershipRepository, GroupMemberships } from '#src/features/generations/model/group-membership-repository.ts';
import { RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { completed } from '#tests/helpers/application-scenarios.ts';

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

layer(applicationLayer, {
  buildPerTest: true,
})('Interrupting a repeat', (it) => {
  it.effect('keeps the repeat in the group it started when interrupted while it is claimed', () => {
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
});
