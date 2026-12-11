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

/**
 * The fake issue by where it is.
 */
const REF = {
  issue: ISSUE,
  repository: REPOSITORY,
};

/**
 * What the failures of a state tried.
 */
const triedOf = (state: Option.Option<State>) => {
  return Option.map(state, (held) => {
    return Array.map(held.failures, (failure) => {
      return failure.tried;
    });
  });
};

/**
 * The path a park step writes to.
 */
const ISSUE_PATH = `repos/${REPOSITORY}/issues/${ISSUE}`;

layer(FakeRepository.layer, {
  buildPerTest: true,
})('Parking a task that crashes half way', (it) => {
  it.effect('puts ready-for-human on before the state is written, so a crash between them parks by the label and one failure; the same call completes it', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a');
      yield* failTask(REF, 'run-a', 'first attempt');
      yield* TestClock.adjust(Duration.minutes(1));
      yield* fakeRepository.failNext('PATCH repos/acme/widgets/issues/comments/');

      const broken = yield* Effect.exit(failTask(REF, 'run-a', 'second attempt'));
      const crashed = yield* fakeRepository.issue;
      const crashedState = yield* onlyStateOf(fakeRepository);
      const outcome = yield* failTask(REF, 'run-a', 'second attempt');
      const held = yield* fakeRepository.issue;
      const state = yield* onlyStateOf(fakeRepository);
      const claimIds = yield* claimIdsOf(fakeRepository);

      assert.deepStrictEqual(failureTagOf(broken), Option.some('GitHubFailed'));
      assert.include(crashed.labels, 'ready-for-human');
      assert.deepStrictEqual(triedOf(crashedState), Option.some(['first attempt']));
      assertSuccess(outcome, 'parked');
      assert.deepStrictEqual(held.labels, ['ready-for-human']);
      assert.deepStrictEqual(held.assignees, [OWNER]);
      assert.deepStrictEqual(claimIds, []);
      assert.deepStrictEqual(triedOf(state), Option.some(['first attempt', 'second attempt']));
    });
  });

  it.effect('completes the parking where it crashed after the state, before in-progress went off', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a');
      yield* failTask(REF, 'run-a', 'first attempt');
      yield* fakeRepository.failNext(`DELETE ${ISSUE_PATH}/labels/in-progress`);

      const broken = yield* Effect.exit(failTask(REF, 'run-a', 'second attempt'));
      const crashedState = yield* onlyStateOf(fakeRepository);
      const outcome = yield* failTask(REF, 'run-a', 'second attempt');
      const held = yield* fakeRepository.issue;
      const state = yield* onlyStateOf(fakeRepository);

      assert.deepStrictEqual(failureTagOf(broken), Option.some('GitHubFailed'));
      assert.deepStrictEqual(triedOf(crashedState), Option.some(['first attempt', 'second attempt']));
      assertSuccess(outcome, 'parked');
      assert.deepStrictEqual(held.labels, ['ready-for-human']);
      assert.deepStrictEqual(held.assignees, [OWNER]);
      assert.deepStrictEqual(triedOf(state), Option.some(['first attempt', 'second attempt']));
    });
  });

  it.effect('refuses a late call after the owner took ready-for-human off, and does not put it back', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a');
      yield* failTask(REF, 'run-a', 'first attempt');
      yield* fakeRepository.failNext(`POST ${ISSUE_PATH}/assignees`);
      yield* Effect.exit(failTask(REF, 'run-a', 'second attempt'));
      yield* releaseClaim(REF, 'run-a');
      yield* fakeRepository.clearLabels;

      const outcome = yield* failTask(REF, 'run-a', 'second attempt');
      const held = yield* fakeRepository.issue;

      assertFailure(outcome, 'Run run-a does not hold issue #7: no claim is live.');
      assert.deepStrictEqual(held.labels, []);
    });
  });
});
