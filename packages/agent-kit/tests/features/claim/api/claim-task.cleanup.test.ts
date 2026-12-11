import { assert, layer } from '@effect/vitest';
import { printedBy } from '@microeinhundert/test-kit/features/logs/lib/console-output.ts';
import { forkUntilSleeping } from '@microeinhundert/test-kit/shared/lib/sleeping-fiber.ts';
import { Duration, Effect, Fiber, Option, Result } from 'effect';
import { TestClock } from 'effect/testing';

import { claimTask, SETTLE_DELAY } from '#src/features/claim/api/claim-task.ts';
import { failureTagOf } from '#tests/helpers/failure-tag.ts';
import { ISSUE, OWNER, REPOSITORY } from '#tests/helpers/fake-paths.ts';
import { FakeRepository } from '#tests/helpers/fake-repository.ts';
import { claimIdsOf } from '#tests/helpers/fake-state.ts';
import { atNoon, claimAs } from '#tests/helpers/settled-claim.ts';

/**
 * The path of the comments of the fake issue, whose listing after the claim was posted a case breaks.
 */
const LISTING = `GET repos/${REPOSITORY}/issues/${ISSUE}/comments`;

/**
 * The read of the issue itself, which a claim makes first, before it posts anything.
 */
const ISSUE_READ = `GET repos/${REPOSITORY}/issues/${ISSUE}`;

layer(FakeRepository.layer, {
  buildPerTest: true,
})('A claim that fails after it was posted', (it) => {
  it.effect('deletes the claim it posted where the listing fails, and keeps the older claims of its run', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a');
      yield* fakeRepository.failNext(LISTING);

      const exit = yield* Effect.exit(claimAs('run-a'));
      const claimIds = yield* claimIdsOf(fakeRepository);

      assert.deepStrictEqual(failureTagOf(exit), Option.some('GitHubFailed'));
      assert.deepStrictEqual(claimIds, [100]);
    });
  });

  it.effect('deletes the claim it posted where the delete of a lost claim fails, and keeps the older claims', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a');
      yield* fakeRepository.claimComment(OWNER, {
        run: 'run-b',
        ttlMinutes: 30,
      });
      yield* fakeRepository.failNext(`DELETE repos/${REPOSITORY}/issues/comments/102`);

      const exit = yield* Effect.exit(claimAs('run-a'));
      const claimIds = yield* claimIdsOf(fakeRepository);

      assert.deepStrictEqual(failureTagOf(exit), Option.some('GitHubFailed'));
      assert.deepStrictEqual(claimIds, [100, 101]);
    });
  });

  it.effect('deletes the claim it posted where the label cannot be put on after a win', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.failNext(`POST repos/${REPOSITORY}/issues/${ISSUE}/labels`);

      const exit = yield* Effect.exit(claimAs('run-a'));
      const claimIds = yield* claimIdsOf(fakeRepository);

      assert.deepStrictEqual(failureTagOf(exit), Option.some('GitHubFailed'));
      assert.deepStrictEqual(claimIds, []);
    });
  });

  it.effect('deletes the claim it posted where it is interrupted during the settle delay, and keeps the older claims', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a');

      const fiber = yield* forkUntilSleeping(
        claimTask({
          issue: ISSUE,
          repository: REPOSITORY,
          run: 'run-a',
          ttlMinutes: 120,
        }),
        SETTLE_DELAY,
      );

      const sleeping = yield* fakeRepository.writes;

      yield* Fiber.interrupt(fiber);

      const claimIds = yield* claimIdsOf(fakeRepository);
      const writes = yield* fakeRepository.writes;

      assert.notInclude(sleeping, `DELETE repos/${REPOSITORY}/issues/comments/101`);
      assert.include(writes, `DELETE repos/${REPOSITORY}/issues/comments/101`);
      assert.deepStrictEqual(claimIds, [100]);
    });
  });

  it.effect('is no failure of a won claim where an expired claim cannot be swept away', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.claimComment(OWNER, {
        run: 'run-dead',
        ttlMinutes: 5,
      });
      yield* fakeRepository.failNext(`DELETE repos/${REPOSITORY}/issues/comments/100`);

      yield* TestClock.adjust(Duration.minutes(6));

      const outcome = yield* claimAs('run-b');
      const held = yield* fakeRepository.issue;
      const claimIds = yield* claimIdsOf(fakeRepository);

      assert.isTrue(Result.isSuccess(outcome));
      assert.deepStrictEqual(held.labels, ['in-progress']);
      assert.deepStrictEqual(claimIds, [100, 101]);
    });
  });

  it.effect('judges the claims at the time its own claim was created where GitHub’s clock is ahead, and sweeps what ran out by then', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.claimComment(OWNER, {
        run: 'run-b',
        ttlMinutes: 5,
      });
      yield* fakeRepository.skewBy(Duration.minutes(6));

      const outcome = yield* claimAs('run-a');
      const claimIds = yield* claimIdsOf(fakeRepository);

      assert.isTrue(Result.isSuccess(outcome));
      assert.deepStrictEqual(claimIds, [101]);
    });
  });

  it.effect('deletes the claim whose post landed but whose answer never came, and keeps the older claims', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a');
      yield* fakeRepository.failNext(`POST repos/${REPOSITORY}/issues/${ISSUE}/comments`, {
        lands: true,
      });

      const exit = yield* Effect.exit(claimAs('run-a'));
      const claimIds = yield* claimIdsOf(fakeRepository);

      assert.deepStrictEqual(failureTagOf(exit), Option.some('GitHubFailed'));
      assert.deepStrictEqual(claimIds, [100]);
    });
  });

  it.effect('leaves no label where the label cannot be put on, which is the last step of a win', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.failNext(`POST repos/${REPOSITORY}/issues/${ISSUE}/labels`);
      yield* Effect.exit(claimAs('run-a'));

      const held = yield* fakeRepository.issue;
      const writes = yield* fakeRepository.writes;

      assert.deepStrictEqual(held.labels, []);
      assert.notInclude(writes, `DELETE repos/${REPOSITORY}/issues/${ISSUE}/labels/in-progress`);
    });
  });

  it.effect('takes the label off where it landed but its answer never came, and no claim holds the issue', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.failNext(`POST repos/${REPOSITORY}/issues/${ISSUE}/labels`, {
        lands: true,
      });
      yield* Effect.exit(claimAs('run-a'));

      const held = yield* fakeRepository.issue;
      const claimIds = yield* claimIdsOf(fakeRepository);

      assert.deepStrictEqual(held.labels, []);
      assert.deepStrictEqual(claimIds, []);
    });
  });

  it.effect('keeps the label that was on the issue before the attempt, whatever becomes of the attempt', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.labelWith('in-progress');
      yield* fakeRepository.failNext(`POST repos/${REPOSITORY}/issues/${ISSUE}/labels`, {
        lands: true,
      });
      yield* Effect.exit(claimAs('run-a'));

      const held = yield* fakeRepository.issue;

      assert.deepStrictEqual(held.labels, ['in-progress']);
    });
  });

  it.effect('deletes the claim whose id it knows at once, where even the listing is gone', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.failNext(LISTING);
      yield* fakeRepository.failNext(LISTING);

      const printed = yield* printedBy(claimAs('run-a').pipe(Effect.exit));
      const claimIds = yield* claimIdsOf(fakeRepository);

      assert.deepStrictEqual(failureTagOf(printed.value), Option.some('GitHubFailed'));
      assert.deepStrictEqual(claimIds, []);
      assert.deepStrictEqual(printed.errorLines, ['claim: could not clean up; run release to be sure no claim of this attempt is left.']);
    });
  });

  it.effect('leaves the claim and the label of another attempt of the same run alone, where its own post landed and failed', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.afterNextCall(
        ISSUE_READ,
        Effect.andThen(
          fakeRepository.claimComment(OWNER, {
            attempt: 'other-attempt',
            run: 'run-a',
            ttlMinutes: 120,
          }),
          fakeRepository.labelWith('in-progress'),
        ),
      );
      yield* fakeRepository.failNext(`POST repos/${REPOSITORY}/issues/${ISSUE}/comments`, {
        lands: true,
      });

      const exit = yield* Effect.exit(claimAs('run-a'));
      const claimIds = yield* claimIdsOf(fakeRepository);
      const held = yield* fakeRepository.issue;

      assert.deepStrictEqual(failureTagOf(exit), Option.some('GitHubFailed'));
      assert.deepStrictEqual(claimIds, [100]);
      assert.deepStrictEqual(held.labels, ['in-progress']);
    });
  });

  it.effect('counts only the claims of other attempts as holding the issue, where its own claim cannot be deleted at once', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.failNext(`POST repos/${REPOSITORY}/issues/${ISSUE}/labels`, {
        lands: true,
      });
      yield* fakeRepository.failNext(`DELETE repos/${REPOSITORY}/issues/comments/100`);
      yield* Effect.exit(claimAs('run-a'));

      const held = yield* fakeRepository.issue;
      const claimIds = yield* claimIdsOf(fakeRepository);

      assert.deepStrictEqual(held.labels, []);
      assert.deepStrictEqual(claimIds, []);
    });
  });
});
