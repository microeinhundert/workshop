import { assert, describe, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { answerAlways, answerNext, recordedCalls } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, Function, MutableRef, Stream } from 'effect';
import { TestClock } from 'effect/testing';

import { AcceptedSubmissionSchema, BflJobIdSchema, BflPollingUrlSchema } from '#src/features/generations/model/provider-outcome.ts';
import { BflError, BflRequestFailed } from '#src/shared/model/bfl-failures.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { listedCover, memberRef, onlyListedGroup, startedGroup } from '#tests/helpers/application-scenarios.ts';
import { checkGeneration } from '#tests/helpers/generation-checks.ts';
import { expectSubmissions, keepPending, statusChecks } from '#tests/helpers/provider-probes.ts';

/**
 * Makes the provider give every accepted submission its own polling URL, numbered in submission order, so a test
 * can tell which member a status check was for.
 */
const numberPollingUrls = ApplicationFixture.useSync((applicationFixture) => {
  const submissions = MutableRef.make(0);

  answerAlways(applicationFixture.generator.submit, () => {
    const index = MutableRef.getAndIncrement(submissions);

    return Effect.succeed(
      AcceptedSubmissionSchema.make({
        bflId: BflJobIdSchema.make(`job-${index}`),
        pollingUrl: BflPollingUrlSchema.make(`poll-${index}`),
      }),
    );
  });
});

/**
 * The polling URLs of the status checks the provider received after the given number of earlier checks.
 */
const checkedUrlsAfter = (earlier: number) => {
  return ApplicationFixture.useSync((applicationFixture) => {
    return Array.map(Array.drop(recordedCalls(applicationFixture.generator.poll), earlier), ([url]) => {
      return url;
    });
  });
};

/**
 * Starts a fully submitted group of six members with numbered polling URLs whose status checks stay pending.
 */
const pendingSixMembers = Effect.gen(function* () {
  yield* numberPollingUrls;
  const started = yield* startedGroup(6);
  yield* started.app.submitGroup({
    ...started.ref,
    count: 6,
  });
  yield* keepPending;

  return started;
});

layer(applicationLayer, {
  buildPerTest: true,
})('Generation group progress', (it) => {
  describe('Group polls', () => {
    it.effect('lists one group instead of its individual members', () => {
      return Effect.gen(function* () {
        const { app } = yield* startedGroup(3);

        const { generations } = yield* app.listGenerations({});

        const listed = Array.map(generations, (card) => {
          return card.requestId;
        });

        assert.deepStrictEqual(listed, ['group-request']);
      });
    });

    it.effect('groups draft history as well as the library', () => {
      return Effect.gen(function* () {
        const { app, draft } = yield* startedGroup(3);

        const { generations } = yield* app.history({
          draftId: draft.id,
        });

        assert.lengthOf(generations, 1);
      });
    });

    it.effect('reads a group’s status without contacting BFL', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* startedGroup(4);

        yield* app.groupStatus(ref);

        const checks = yield* statusChecks;
        assert.strictEqual(checks, 0);
      });
    });

    it.effect('never submits the remaining images of a group request while polling', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* startedGroup(4);

        yield* app.pollGroup({
          ...ref,
          pollCursor: 0,
        });

        yield* expectSubmissions(3);
      });
    });

    it.effect('records each member’s result independently', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* startedGroup(3);

        const polled = yield* app.pollGroup({
          ...ref,
          pollCursor: 0,
        });

        assert.strictEqual(polled.counts.ready, 3);
      });
    });

    it.effect('resumes the next poll at the members after those already checked', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* pendingSixMembers;

        const first = yield* app.pollGroup({
          ...ref,
          pollCursor: 0,
        });

        yield* app.pollGroup({
          ...ref,
          pollCursor: first.nextPollCursor,
        });

        const checked = yield* checkedUrlsAfter(3);
        assert.deepStrictEqual(checked, ['poll-3', 'poll-4', 'poll-5']);
      });
    });

    it.effect('keeps the other members’ results when one status check fails', () => {
      return Effect.gen(function* () {
        const applicationFixture = yield* ApplicationFixture;
        const { app, ref } = yield* startedGroup(3);
        answerNext(
          applicationFixture.generator.poll,
          Function.constant(
            Effect.fail(
              BflError.make({
                message: 'Rate limited',
                reason: BflRequestFailed.make(),
              }),
            ),
          ),
        );

        const polled = yield* app.pollGroup({
          ...ref,
          pollCursor: 0,
        });

        assert.strictEqual(polled.counts.ready, 2);
        assert.lengthOf(polled.pollErrors, 1);
      });
    });

    it.effect('refreshes the listed group when one of its members is polled', () => {
      return Effect.gen(function* () {
        const { app, group } = yield* startedGroup(2);
        const member = yield* memberRef(group, 0);

        yield* checkGeneration(app, member);

        const cover = yield* listedCover(app);
        assertSome(cover, member.requestId);
      });
    });

    it.effect('shows a member’s result and a member’s deletion in the counts of the listed group', () => {
      return Effect.gen(function* () {
        const { app, group } = yield* startedGroup(2);
        const polled = yield* memberRef(group, 0);
        const deleted = yield* memberRef(group, 1);

        yield* checkGeneration(app, polled);
        yield* app.deleteGeneration(deleted);

        const card = yield* onlyListedGroup(app);

        assert.deepInclude(card, {
          count: 2,
          kind: 'group',
        });
        assert.deepInclude(card, {
          counts: {
            active: 0,
            deleted: 1,
            failed: 0,
            ready: 1,
            unknown: 0,
          },
        });
      });
    });

    it.effect('refreshes the listed group when a wait for one of its members ends', () => {
      return Effect.gen(function* () {
        const { app, group } = yield* startedGroup(2);
        const member = yield* memberRef(group, 0);

        yield* app.waitForGeneration({
          ...member,
          waitSeconds: 0,
        });

        const cover = yield* listedCover(app);
        assertSome(cover, member.requestId);
      });
    });

    it.effect('keeps polling only while members are still generating', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* startedGroup(2);
        yield* keepPending;

        const polled = yield* app.pollGroup({
          ...ref,
          pollCursor: 0,
        });

        assert.isTrue(polled.polling.continuePolling);
      });
    });
  });

  describe('Group progress stream', () => {
    it.effect('polls a generating group right away, then once per check interval', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* startedGroup(2);
        yield* keepPending;

        yield* app.groupProgress(ref).pipe(Stream.runDrain, Effect.forkScoped);
        yield* TestClock.adjust(Duration.seconds(1));
        const first = yield* statusChecks;
        yield* TestClock.adjust(Duration.seconds(1));
        const second = yield* statusChecks;

        assert.deepStrictEqual([first, second], [2, 4]);
      });
    });

    it.effect('resumes each poll at the members after those already checked', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* pendingSixMembers;

        yield* app.groupProgress(ref).pipe(Stream.runDrain, Effect.forkScoped);
        yield* TestClock.adjust(Duration.seconds(2));

        const checked = yield* checkedUrlsAfter(3);
        assert.deepStrictEqual(checked, ['poll-3', 'poll-4', 'poll-5']);
      });
    });

    it.effect('ends once the group settles', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* startedGroup(6);
        yield* app.submitGroup({
          ...ref,
          count: 6,
        });

        const following = yield* app.groupProgress(ref).pipe(Stream.runCollect, Effect.forkScoped);
        yield* TestClock.adjust(Duration.seconds(2));
        const states = yield* Fiber.join(following);

        const progress = Array.map(states, (state) => {
          return [state.counts.ready, state.polling.continuePolling];
        });

        assert.deepStrictEqual(progress, [
          [3, true],
          [6, false],
        ]);
      });
    });

    it.effect('never submits the remaining images of a group request while following progress', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* startedGroup(4);

        yield* Stream.runHead(app.groupProgress(ref));

        yield* expectSubmissions(3);
      });
    });

    it.effect('stops polling once its reader is interrupted', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* startedGroup(2);
        yield* keepPending;

        const following = yield* app.groupProgress(ref).pipe(Stream.runDrain, Effect.forkScoped);
        yield* TestClock.adjust(Duration.seconds(1));
        yield* Fiber.interrupt(following);
        yield* TestClock.adjust(Duration.seconds(30));

        const checks = yield* statusChecks;
        assert.strictEqual(checks, 2);
      });
    });
  });
});
