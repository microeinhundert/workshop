import { assert, layer } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { releaseClaim } from '#src/features/claim/api/release-claim.ts';
import { failureTagOf } from '#tests/helpers/failure-tag.ts';
import { ISSUE, OWNER, REPOSITORY } from '#tests/helpers/fake-paths.ts';
import { FakeRepository } from '#tests/helpers/fake-repository.ts';
import { commentIdsOf } from '#tests/helpers/fake-state.ts';
import { atNoon } from '#tests/helpers/settled-claim.ts';

layer(FakeRepository.layer, {
  buildPerTest: true,
})('Releasing a task', (it) => {
  it.effect('deletes every claim of the run and leaves the claims of other runs and other comments', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.claimComment(OWNER, {
        run: 'run-a',
        ttlMinutes: 30,
      });
      yield* fakeRepository.claimComment(OWNER, {
        run: 'run-b',
        ttlMinutes: 30,
      });
      yield* fakeRepository.claimComment(OWNER, {
        run: 'run-a',
        ttlMinutes: 60,
      });
      yield* fakeRepository.comment(OWNER, 'a remark');

      const released = yield* releaseClaim(
        {
          issue: ISSUE,
          repository: REPOSITORY,
        },
        'run-a',
      );

      const ids = yield* commentIdsOf(fakeRepository);

      assert.strictEqual(released, 2);
      assert.deepStrictEqual(ids, [101, 103]);
    });
  });

  it.effect('is no failure where the run had no claim', () => {
    return Effect.gen(function* () {
      const fakeRepository = yield* FakeRepository;

      const released = yield* releaseClaim(
        {
          issue: ISSUE,
          repository: REPOSITORY,
        },
        'run-a',
      );

      const writes = yield* fakeRepository.writes;

      assert.strictEqual(released, 0);
      assert.deepStrictEqual(writes, []);
    });
  });

  it.effect('is no failure where another run deleted a claim meanwhile (404) and the claim is gone', () => {
    return Effect.gen(function* () {
      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.claimComment(OWNER, {
        run: 'run-a',
        ttlMinutes: 30,
      });
      yield* fakeRepository.failNext(`DELETE repos/${REPOSITORY}/issues/comments/100`, {
        removes: [100],
      });

      const released = yield* releaseClaim(
        {
          issue: ISSUE,
          repository: REPOSITORY,
        },
        'run-a',
      );

      const ids = yield* commentIdsOf(fakeRepository);

      assert.strictEqual(released, 1);
      assert.deepStrictEqual(ids, []);
    });
  });

  it.effect('fails where a claim of the run cannot be deleted and is still there', () => {
    return Effect.gen(function* () {
      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.claimComment(OWNER, {
        run: 'run-a',
        ttlMinutes: 30,
      });
      yield* fakeRepository.failNext(`DELETE repos/${REPOSITORY}/issues/comments/100`);

      const exit = yield* Effect.exit(
        releaseClaim(
          {
            issue: ISSUE,
            repository: REPOSITORY,
          },
          'run-a',
        ),
      );

      assert.deepStrictEqual(failureTagOf(exit), Option.some('GitHubFailed'));
    });
  });
});
