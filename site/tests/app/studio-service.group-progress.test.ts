import { describe, layer } from '@effect/vitest';
import { deepStrictEqual, strictEqual } from '@effect/vitest/utils';
import { Array, Effect, Fiber, MutableRef, Option, Stream } from 'effect';
import { TestClock } from 'effect/testing';

import { listedCover, memberRef, startedGroup } from '#tests/helpers/application-scenarios.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application.ts';
import { expectSubmissions, keepPending, statusChecks } from '#tests/helpers/provider-probes.ts';
import { AcceptedSubmissionSchema } from '@/features/generations/model/provider-outcome';
import { BflError, BflRequestFailed } from '@/shared/model/bfl-errors';

/**
 * Makes the provider give every accepted submission its own polling URL, numbered in submission order, so a test
 * can tell which member a status check was for.
 */
const numberPollingUrls = ApplicationFixture.useSync((fixture) => {
  const submissions = MutableRef.make(0);

  fixture.generator.submit.mockImplementation(() => {
    const index = MutableRef.getAndIncrement(submissions);

    return Effect.succeed(AcceptedSubmissionSchema.make({ bfl_id: `job-${index}`, polling_url: `poll-${index}` }));
  });
});

/**
 * The polling URLs of the status checks the provider received after the given number of earlier checks.
 */
const checkedUrlsAfter = (earlier: number) => {
  return ApplicationFixture.useSync((fixture) => {
    return Array.map(Array.drop(fixture.generator.poll.mock.calls, earlier), ([url]) => {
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
  yield* started.app.submitGroup(started.ref, 6);
  yield* keepPending;

  return started;
});

// Every case runs on its own application fixture.
layer(applicationLayer, { buildPerTest: true })((it) => {
  describe('Group polls', () => {
    it.effect('lists one group instead of its individual members', () => {
      return Effect.gen(function* () {
        const { app } = yield* startedGroup(3);
        const { generations } = yield* app.listGenerations();
        deepStrictEqual(
          Array.map(generations, (card) => {
            return card.request_id;
          }),
          ['group-request'],
        );
      });
    });

    it.effect('groups draft history as well as the library', () => {
      return Effect.gen(function* () {
        const { app, draft } = yield* startedGroup(3);
        strictEqual((yield* app.history(draft.id)).generations.length, 1);
      });
    });

    it.effect('reads a group’s status without contacting BFL', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* startedGroup(4);
        yield* app.groupStatus(ref);
        const checks = yield* statusChecks;
        strictEqual(checks, 0);
      });
    });

    it.effect('never submits queued members while polling', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* startedGroup(4);
        yield* app.pollGroup(ref, 0);
        yield* expectSubmissions(3);
      });
    });

    it.effect('records each member’s result independently', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* startedGroup(3);
        strictEqual((yield* app.pollGroup(ref, 0)).counts.ready, 3);
      });
    });

    it.effect('resumes the next poll at the members after those already checked', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* pendingSixMembers;
        const first = yield* app.pollGroup(ref, 0);
        yield* app.pollGroup(ref, first.next_poll_cursor);
        const checked = yield* checkedUrlsAfter(3);
        deepStrictEqual(checked, ['poll-3', 'poll-4', 'poll-5']);
      });
    });

    it.effect('keeps the other members’ results when one status check fails', () => {
      return Effect.gen(function* () {
        const fixture = yield* ApplicationFixture;
        const { app, ref } = yield* startedGroup(3);
        fixture.generator.poll.mockReturnValueOnce(Effect.fail(BflError.make({ message: 'Rate limited', reason: BflRequestFailed.make() })));
        const polled = yield* app.pollGroup(ref, 0);
        deepStrictEqual([polled.counts.ready, polled.poll_errors.length], [2, 1]);
      });
    });

    it.effect('refreshes the listed group when one of its members is polled', () => {
      return Effect.gen(function* () {
        const { app, group } = yield* startedGroup(2);
        const member = yield* memberRef(group, 0);
        yield* app.poll(member);
        const cover = yield* listedCover(app);
        deepStrictEqual(cover, Option.some(member.request_id));
      });
    });

    it.effect('refreshes the listed group when a wait for one of its members ends', () => {
      return Effect.gen(function* () {
        const { app, group } = yield* startedGroup(2);
        const member = yield* memberRef(group, 0);
        yield* app.waitForGeneration(member, 0);
        const cover = yield* listedCover(app);
        deepStrictEqual(cover, Option.some(member.request_id));
      });
    });

    it.effect('keeps polling only while members are still generating', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* startedGroup(2);
        yield* keepPending;
        strictEqual((yield* app.pollGroup(ref, 0)).polling.continue_polling, true);
      });
    });
  });

  describe('Group progress stream', () => {
    it.effect('polls a generating group right away, then once per check interval', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* startedGroup(2);
        yield* keepPending;
        yield* Effect.forkScoped(Stream.runDrain(app.groupProgress(ref)));
        yield* TestClock.adjust('1 second');
        const first = yield* statusChecks;
        yield* TestClock.adjust('1 second');
        const second = yield* statusChecks;
        deepStrictEqual([first, second], [2, 4]);
      });
    });

    it.effect('resumes each poll at the members after those already checked', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* pendingSixMembers;
        yield* Effect.forkScoped(Stream.runDrain(app.groupProgress(ref)));
        yield* TestClock.adjust('2 seconds');
        const checked = yield* checkedUrlsAfter(3);
        deepStrictEqual(checked, ['poll-3', 'poll-4', 'poll-5']);
      });
    });

    it.effect('ends once the group settles', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* startedGroup(6);
        yield* app.submitGroup(ref, 6);
        const following = yield* Effect.forkScoped(Stream.runCollect(app.groupProgress(ref)));
        yield* TestClock.adjust('2 seconds');
        const states = yield* Fiber.join(following);

        const progress = Array.map(states, (state) => {
          return [state.counts.ready, state.polling.continue_polling];
        });

        deepStrictEqual(progress, [
          [3, true],
          [6, false],
        ]);
      });
    });

    it.effect('never submits queued members while following progress', () => {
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
        const following = yield* Effect.forkScoped(Stream.runDrain(app.groupProgress(ref)));
        yield* TestClock.adjust('1 second');
        yield* Fiber.interrupt(following);
        yield* TestClock.adjust('30 seconds');
        const checks = yield* statusChecks;
        strictEqual(checks, 2);
      });
    });
  });
});
