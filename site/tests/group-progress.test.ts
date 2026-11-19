import { layer } from '@effect/vitest';
import { deepStrictEqual, strictEqual } from '@effect/vitest/utils';
import { Array, Effect, Option } from 'effect';

import { BflError, BflRequestFailed } from '@/shared/model/errors';

import { ApplicationFixture, applicationLayer, keepPending, listedCover, memberRef, startedGroup } from './helpers/application.ts';

layer(applicationLayer, { buildPerTest: true })('Generation group progress', (it) => {
  it.effect('lists one group instead of its individual members', () => {
    return Effect.gen(function* () {
      const { app } = yield* startedGroup(3);
      const { generations } = yield* app.listGenerations();
      deepStrictEqual(
        Array.map(generations, (card) => {
          return card.request_id;
        }),
        ['bulk-request'],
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
      const fixture = yield* ApplicationFixture;
      const { app, ref } = yield* startedGroup(4);
      yield* app.bulkStatus(ref);
      strictEqual(fixture.generator.poll.mock.calls.length, 0);
    });
  });

  it.effect('never submits queued members while polling', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const { app, ref } = yield* startedGroup(4);
      yield* app.pollBulk(ref);
      strictEqual(fixture.generator.submit.mock.calls.length, 3);
    });
  });

  it.effect('records each member’s result independently', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(3);
      strictEqual((yield* app.pollBulk(ref)).counts.ready, 3);
    });
  });

  it.effect('advances through more than one polling slice', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(6);
      yield* app.generateBulk(ref, 6);
      const first = yield* app.pollBulk(ref);
      strictEqual((yield* app.pollBulk(ref, first.next_poll_cursor)).counts.ready, 6);
    });
  });

  it.effect('keeps the other members’ results when one status check fails', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const { app, ref } = yield* startedGroup(3);
      fixture.generator.poll.mockReturnValueOnce(Effect.fail(BflError.make({ message: 'Rate limited', reason: BflRequestFailed.make() })));
      const polled = yield* app.pollBulk(ref);
      deepStrictEqual([polled.counts.ready, polled.poll_errors.length], [2, 1]);
    });
  });

  it.effect('refreshes the listed group when one of its members is polled', () => {
    return Effect.gen(function* () {
      const { app, group } = yield* startedGroup(2);
      const member = yield* memberRef(group, 0);
      yield* app.poll(member);
      const cover = yield* listedCover(app);
      deepStrictEqual(cover, Option.some(member.requestId));
    });
  });

  it.effect('refreshes the listed group when a wait for one of its members ends', () => {
    return Effect.gen(function* () {
      const { app, group } = yield* startedGroup(2);
      const member = yield* memberRef(group, 0);
      yield* app.waitForGeneration(member, 0);
      const cover = yield* listedCover(app);
      deepStrictEqual(cover, Option.some(member.requestId));
    });
  });

  it.effect('keeps polling only while members are still generating', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(2);
      yield* keepPending;
      strictEqual((yield* app.pollBulk(ref)).polling.continue_polling, true);
    });
  });
});
