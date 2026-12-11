import { assert, layer } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { Array, Duration, Effect, Option } from 'effect';
import { TestClock } from 'effect/testing';

import { failTask } from '#src/features/claim/api/fail-task.ts';
import { releaseClaim } from '#src/features/claim/api/release-claim.ts';
import type { State } from '#src/features/claim/model/claim-records.ts';
import { failureTagOf } from '#tests/helpers/failure-tag.ts';
import { ISSUE, OWNER, REPOSITORY } from '#tests/helpers/fake-paths.ts';
import { FakeRepository } from '#tests/helpers/fake-repository.ts';
import { claimIdsOf, onlyStateOf } from '#tests/helpers/fake-state.ts';
import { atNoon, claimAs } from '#tests/helpers/settled-claim.ts';
import { timeOf } from '#tests/helpers/times.ts';

/**
 * The fake issue by where it is.
 */
const REF = {
  issue: ISSUE,
  repository: REPOSITORY,
};

/**
 * What the failures of the only state of the fake issue tried.
 */
const triedOf = (state: Option.Option<State>) => {
  return Option.map(state, (held) => {
    return Array.map(held.failures, (failure) => {
      return failure.tried;
    });
  });
};

layer(FakeRepository.layer, {
  buildPerTest: true,
})('Failing a task again after it was parked', (it) => {
  it.effect('completes the parking where the owner could not be assigned, with exactly two failures', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a');
      yield* failTask(REF, 'run-a', 'first attempt');
      yield* TestClock.adjust(Duration.minutes(1));
      yield* fakeRepository.failNext(`POST repos/${REPOSITORY}/issues/${ISSUE}/assignees`);

      const broken = yield* Effect.exit(failTask(REF, 'run-a', 'second attempt'));
      const outcome = yield* failTask(REF, 'run-a', 'second attempt');
      const held = yield* fakeRepository.issue;
      const state = yield* onlyStateOf(fakeRepository);
      const claimIds = yield* claimIdsOf(fakeRepository);

      assert.deepStrictEqual(failureTagOf(broken), Option.some('GitHubFailed'));
      assertSuccess(outcome, 'parked');
      assert.deepStrictEqual(held.labels, ['ready-for-human']);
      assert.deepStrictEqual(held.assignees, [OWNER]);
      assert.deepStrictEqual(claimIds, []);
      assert.deepStrictEqual(triedOf(state), Option.some(['first attempt', 'second attempt']));
    });
  });

  it.effect('completes the parking of the run that wrote the last failure although its claims are deleted already', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a');
      yield* failTask(REF, 'run-a', 'first attempt');
      yield* fakeRepository.failNext(`POST repos/${REPOSITORY}/issues/${ISSUE}/assignees`);
      yield* Effect.exit(failTask(REF, 'run-a', 'second attempt'));
      yield* releaseClaim(REF, 'run-a');

      const outcome = yield* failTask(REF, 'run-a', 'second attempt');
      const held = yield* fakeRepository.issue;
      const state = yield* onlyStateOf(fakeRepository);

      assertSuccess(outcome, 'parked');
      assert.deepStrictEqual(held.assignees, [OWNER]);
      assert.deepStrictEqual(triedOf(state), Option.some(['first attempt', 'second attempt']));
    });
  });

  it.effect('refuses a run that did not write the last failure and holds nothing, as before', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      yield* claimAs('run-a');
      yield* failTask(REF, 'run-a', 'first attempt');
      yield* failTask(REF, 'run-a', 'second attempt');

      const outcome = yield* failTask(REF, 'run-b', 'third attempt');

      assertFailure(outcome, 'Run run-b does not hold issue #7: no claim is live.');
    });
  });

  it.effect('parks where another run deleted a claim meanwhile (404), the claim being gone', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a');
      yield* failTask(REF, 'run-a', 'first attempt');
      yield* fakeRepository.failNext(`DELETE repos/${REPOSITORY}/issues/comments/100`, {
        removes: [100],
      });

      const outcome = yield* failTask(REF, 'run-a', 'second attempt');
      const claimIds = yield* claimIdsOf(fakeRepository);

      assertSuccess(outcome, 'parked');
      assert.deepStrictEqual(claimIds, []);
    });
  });

  it.effect('fails where a claim of the run cannot be deleted and is still there', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a');
      yield* failTask(REF, 'run-a', 'first attempt');
      yield* fakeRepository.failNext(`DELETE repos/${REPOSITORY}/issues/comments/100`);

      const exit = yield* Effect.exit(failTask(REF, 'run-a', 'second attempt'));

      assert.deepStrictEqual(failureTagOf(exit), Option.some('GitHubFailed'));
    });
  });

  it.effect('refuses the run of the last failure where another run holds the task, and touches nothing', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.labelWith('ready-for-human');
      yield* fakeRepository.stateComment(OWNER, {
        failures: [
          {
            at: timeOf('2026-01-01T11:00:00Z'),
            run: 'run-a',
            tried: 'one',
          },
          {
            at: timeOf('2026-01-01T11:30:00Z'),
            run: 'run-a',
            tried: 'two',
          },
        ],
        parked: true,
        updatedAt: timeOf('2026-01-01T11:30:00Z'),
        updatedBy: 'run-a',
      });
      yield* fakeRepository.claimComment(OWNER, {
        run: 'run-b',
        ttlMinutes: 60,
      });

      const outcome = yield* failTask(REF, 'run-a', 'two');
      const writes = yield* fakeRepository.writes;

      assertFailure(outcome, 'Run run-b holds issue #7 until 2026-01-01T13:00:00.000Z, not run run-a.');
      assert.deepStrictEqual(writes, []);
    });
  });

  it.effect('appends no failure twice where the state landed but its answer never came', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a');
      yield* fakeRepository.failNext(`POST repos/${REPOSITORY}/issues/${ISSUE}/comments`, {
        lands: true,
      });

      const broken = yield* Effect.exit(failTask(REF, 'run-a', 'first attempt'));
      const outcome = yield* failTask(REF, 'run-a', 'first attempt');
      const state = yield* onlyStateOf(fakeRepository);

      assert.deepStrictEqual(failureTagOf(broken), Option.some('GitHubFailed'));
      assertSuccess(outcome, 'recorded');
      assert.deepStrictEqual(triedOf(state), Option.some(['first attempt']));
    });
  });

  it.effect('counts the same text again as a new failure once ten minutes have passed since the last', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a');
      yield* failTask(REF, 'run-a', 'the tests hang');
      yield* TestClock.adjust(Duration.minutes(11));

      const outcome = yield* failTask(REF, 'run-a', 'the tests hang');
      const state = yield* onlyStateOf(fakeRepository);

      assertSuccess(outcome, 'parked');
      assert.deepStrictEqual(triedOf(state), Option.some(['the tests hang', 'the tests hang']));
    });
  });
});
