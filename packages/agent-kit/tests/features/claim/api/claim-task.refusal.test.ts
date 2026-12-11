import { assert, layer } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { Effect } from 'effect';

import { OWNER } from '#tests/helpers/fake-paths.ts';
import { FakeRepository } from '#tests/helpers/fake-repository.ts';
import { claimIdsOf } from '#tests/helpers/fake-state.ts';
import { atNoon, claimAs } from '#tests/helpers/settled-claim.ts';
import { timeOf } from '#tests/helpers/times.ts';

layer(FakeRepository.layer, {
  buildPerTest: true,
})('A claim that is refused before it is posted', (it) => {
  it.effect.each([
    {
      label: 'ready-for-human',
    },
    {
      label: 'needs-info',
    },
    {
      label: 'agent-pause',
    },
  ])('names the label $label of the issue and writes nothing', ({ label }) => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.labelWith(label);

      const outcome = yield* claimAs('run-a');
      const writes = yield* fakeRepository.writes;

      assertFailure(outcome, `Issue #7 carries the label ${label}, which keeps the agents off it.`);
      assert.deepStrictEqual(writes, []);
    });
  });

  it.effect('says that the issue is closed, and writes nothing', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.close;

      const outcome = yield* claimAs('run-a');
      const writes = yield* fakeRepository.writes;

      assertFailure(outcome, 'Issue #7 is closed.');
      assert.deepStrictEqual(writes, []);
    });
  });

  it.effect('says that the task is parked for the owner, and writes nothing', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.stateComment(OWNER, {
        failures: [],
        parked: true,
        updatedAt: timeOf('2026-01-01T11:00:00Z'),
        updatedBy: 'run-x',
      });

      const outcome = yield* claimAs('run-a');
      const writes = yield* fakeRepository.writes;

      assertFailure(outcome, 'Issue #7 is parked for the owner after failed attempts.');
      assert.deepStrictEqual(writes, []);
    });
  });

  it.effect('names the holder and until when where another run holds the issue', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      yield* claimAs('run-a', 30);

      const outcome = yield* claimAs('run-b');

      assertFailure(outcome, 'Run run-a holds issue #7 until 2026-01-01T12:30:00.000Z.');
    });
  });

  it.effect('says that a renewal was refused and that the run still holds the issue until when', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a', 30);
      yield* fakeRepository.claimComment(OWNER, {
        run: 'run-b',
        ttlMinutes: 30,
      });

      const outcome = yield* claimAs('run-a', 30);
      const claimIds = yield* claimIdsOf(fakeRepository);

      assertFailure(outcome, 'The renewal of run run-a was refused: another run’s claim is live on issue #7. Run run-a still holds it until 2026-01-01T12:30:00.000Z.');
      assert.deepStrictEqual(claimIds, [100, 101]);
    });
  });
});
