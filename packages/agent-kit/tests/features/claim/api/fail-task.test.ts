import { assert, layer } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { Array, Duration, Effect, Option } from 'effect';
import { TestClock } from 'effect/testing';

import { failTask } from '#src/features/claim/api/fail-task.ts';
import { ISSUE, OWNER, REPOSITORY } from '#tests/helpers/fake-paths.ts';
import { FakeRepository } from '#tests/helpers/fake-repository.ts';
import { claimIdsOf, onlyStateOf } from '#tests/helpers/fake-state.ts';
import { atNoon, claimAs } from '#tests/helpers/settled-claim.ts';

/**
 * Records a failure of a run on the fake issue.
 */
const failAs = (run: string, tried: string) => {
  return failTask(
    {
      issue: ISSUE,
      repository: REPOSITORY,
    },
    run,
    tried,
  );
};

layer(FakeRepository.layer, {
  buildPerTest: true,
})('Failing a task', (it) => {
  it.effect('refuses a run that does not hold the task, and records nothing', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;
      const outcome = yield* failAs('run-a', 'tried');
      const writes = yield* fakeRepository.writes;

      assertFailure(outcome, 'Run run-a does not hold issue #7: no claim is live.');
      assert.deepStrictEqual(writes, []);
    });
  });

  it.effect('records the first failure in the state and keeps the claim and the label', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a');

      const outcome = yield* failAs('run-a', 'the tests hang');
      const held = yield* fakeRepository.issue;
      const state = yield* onlyStateOf(fakeRepository);
      const claimIds = yield* claimIdsOf(fakeRepository);

      assertSuccess(outcome, 'recorded');
      assert.deepStrictEqual(held.labels, ['in-progress']);
      assert.deepStrictEqual(held.assignees, []);
      assert.deepStrictEqual(claimIds, [100]);

      assert.deepStrictEqual(
        Option.map(state, (recorded) => {
          return Array.map(recorded.failures, (failure) => {
            return failure.tried;
          });
        }),
        Option.some(['the tests hang']),
      );
    });
  });

  it.effect('parks the task on the second failure: labels, owner assigned, claims deleted, both attempts kept', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a');
      yield* failAs('run-a', 'first attempt');
      yield* TestClock.adjust(Duration.minutes(1));

      const outcome = yield* failAs('run-a', 'second attempt');
      const held = yield* fakeRepository.issue;
      const state = yield* onlyStateOf(fakeRepository);
      const claimIds = yield* claimIdsOf(fakeRepository);

      assertSuccess(outcome, 'parked');
      assert.deepStrictEqual(held.labels, ['ready-for-human']);
      assert.deepStrictEqual(held.assignees, [OWNER]);
      assert.deepStrictEqual(claimIds, []);
      assert.isTrue(
        Option.exists(state, (parked) => {
          return parked.parked;
        }),
      );

      assert.deepStrictEqual(
        Option.map(state, (parked) => {
          return Array.map(parked.failures, (failure) => {
            return failure.tried;
          });
        }),
        Option.some(['first attempt', 'second attempt']),
      );
    });
  });

  it.effect('parks a task whose label in-progress is off already, without asking GitHub to remove it', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a');
      yield* failAs('run-a', 'first');
      yield* fakeRepository.clearLabels;

      const outcome = yield* failAs('run-a', 'second');
      const writes = yield* fakeRepository.writes;

      assertSuccess(outcome, 'parked');
      assert.notInclude(writes, `DELETE repos/${REPOSITORY}/issues/${ISSUE}/labels/in-progress`);
    });
  });

  it.effect('records the failure of a run that took over, keeping the earlier failures of the run before', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a', 10);
      yield* failAs('run-a', 'a tried');
      yield* TestClock.adjust(Duration.minutes(11));
      yield* claimAs('run-b');

      const outcome = yield* failAs('run-b', 'b tried');
      const state = yield* onlyStateOf(fakeRepository);

      assertSuccess(outcome, 'parked');

      assert.deepStrictEqual(
        Option.map(state, (parked) => {
          return Array.map(parked.failures, (failure) => {
            return `${failure.run}: ${failure.tried}`;
          });
        }),
        Option.some(['run-a: a tried', 'run-b: b tried']),
      );
    });
  });
});
