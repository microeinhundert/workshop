import { assert, layer } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { printedBy } from '@microeinhundert/test-kit/features/logs/lib/console-output.ts';
import { DateTime, Deferred, Effect, Fiber } from 'effect';

import { claimTask } from '#src/features/claim/api/claim-task.ts';
import { ISSUE, OWNER, REPOSITORY } from '#tests/helpers/fake-paths.ts';
import { FakeRepository } from '#tests/helpers/fake-repository.ts';
import { claimIdsOf } from '#tests/helpers/fake-state.ts';
import { atNoon, claimAs } from '#tests/helpers/settled-claim.ts';
import { NOON } from '#tests/helpers/times.ts';

layer(FakeRepository.layer, {
  buildPerTest: true,
})('A claim attempt at its edges', (it) => {
  it.effect('deletes the claim by its id where a real interrupt arrives during the post, before any listing is read', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;
      const posted = yield* Deferred.make<void>();
      const resumed = yield* Deferred.make<void>();

      yield* fakeRepository.afterNextCall(`POST repos/${REPOSITORY}/issues/${ISSUE}/comments`, Effect.andThen(Deferred.succeed(posted, undefined), Deferred.await(resumed)));
      yield* fakeRepository.failNext(`GET repos/${REPOSITORY}/issues/${ISSUE}/comments`);

      const claimFiber = yield* Effect.forkChild(
        claimTask({
          issue: ISSUE,
          repository: REPOSITORY,
          run: 'run-a',
          ttlMinutes: 120,
        }),
      );

      yield* Deferred.await(posted);

      const interruption = yield* Fiber.interrupt(claimFiber).pipe(Effect.forkChild);

      yield* Effect.yieldNow;
      yield* Deferred.succeed(resumed, undefined);
      yield* Fiber.join(interruption);

      const claimIds = yield* claimIdsOf(fakeRepository);
      const writes = yield* fakeRepository.writes;

      assert.include(writes, `DELETE repos/${REPOSITORY}/issues/comments/100`);
      assert.deepStrictEqual(claimIds, []);
    });
  });

  it.effect('names the label step where only taking the label off failed', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.failNext(`POST repos/${REPOSITORY}/issues/${ISSUE}/labels`, {
        lands: true,
      });
      yield* fakeRepository.failNext(`DELETE repos/${REPOSITORY}/issues/${ISSUE}/labels/in-progress`);

      const printed = yield* printedBy(claimAs('run-a').pipe(Effect.exit));

      assert.deepStrictEqual(printed.errorLines, ['claim: could not take the label in-progress off; run release to be sure no claim of this attempt is left.']);
    });
  });

  it.effect('reports it holds the issue until the end of its own claim, not of a sibling attempt’s higher claim', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.afterNextCall(
        `POST repos/${REPOSITORY}/issues/${ISSUE}/comments`,
        fakeRepository.claimComment(OWNER, {
          attempt: 'sibling',
          run: 'run-a',
          ttlMinutes: 720,
        }),
      );

      const outcome = yield* claimAs('run-a', 60);

      assertSuccess(outcome, {
        run: 'run-a',
        until: DateTime.add(NOON, {
          minutes: 60,
        }),
      });
    });
  });
});
