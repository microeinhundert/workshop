import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, String } from 'effect';

import { readClaimComments } from '#src/features/claim/api/claim-comments.ts';
import { failureTagOf } from '#tests/helpers/failure-tag.ts';
import { ISSUE, OWNER, REPOSITORY } from '#tests/helpers/fake-paths.ts';
import { FakeRepository } from '#tests/helpers/fake-repository.ts';

/**
 * The ids of the claims the fake issue's comments hold, as a run reads them.
 */
const claimIdsRead = Effect.map(readClaimComments(REPOSITORY, ISSUE), (listing) => {
  return Array.map(listing.claims, (claim) => {
    return claim.id;
  });
});

/**
 * How many pages of the fake issue's comments were read.
 */
const pagesRead = (reads: readonly string[]) => {
  return Array.filter(reads, String.includes('/comments?')).length;
};

layer(FakeRepository.layer, {
  buildPerTest: true,
})('The claim comments of an issue', (it) => {
  it.effect('are read once where the listing is one page', () => {
    return Effect.gen(function* () {
      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.claimComment(OWNER, {
        run: 'run-a',
        ttlMinutes: 30,
      });

      const claimIds = yield* claimIdsRead;
      const reads = yield* fakeRepository.reads;

      assert.deepStrictEqual(claimIds, [100]);
      assert.strictEqual(pagesRead(reads), 1);
    });
  });

  it.effect('are read twice where the listing spans pages, the same ids both times', () => {
    return Effect.gen(function* () {
      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.remarks(100);
      yield* fakeRepository.claimComment(OWNER, {
        run: 'run-a',
        ttlMinutes: 30,
      });

      const claimIds = yield* claimIdsRead;
      const reads = yield* fakeRepository.reads;

      assert.deepStrictEqual(claimIds, [200]);
      assert.strictEqual(pagesRead(reads), 4);
    });
  });

  it.effect('are read again where a comment was deleted while the listing was read, and the claim that shifted out of sight shows', () => {
    return Effect.gen(function* () {
      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.remarks(100);
      yield* fakeRepository.claimComment(OWNER, {
        run: 'run-a',
        ttlMinutes: 30,
      });
      yield* fakeRepository.shiftAfterFirstPage(100);

      const claimIds = yield* claimIdsRead;

      assert.deepStrictEqual(claimIds, [200]);
    });
  });

  it.effect('fail to be read where the listing keeps changing over four reads', () => {
    return Effect.gen(function* () {
      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.remarks(106);
      yield* fakeRepository.shiftAfterFirstPage(100, 101, 102, 103);

      const exit = yield* Effect.exit(claimIdsRead);

      const reads = yield* fakeRepository.reads;

      assert.deepStrictEqual(failureTagOf(exit), Option.some('GitHubFailed'));
      assert.strictEqual(pagesRead(reads), 8);
    });
  });

  it.effect('count no comment of an account that is gone, whose user GitHub states as null', () => {
    return Effect.gen(function* () {
      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.claimComment(null, {
        run: 'run-x',
        ttlMinutes: 30,
      });

      const claimIds = yield* claimIdsRead;

      assert.deepStrictEqual(claimIds, []);
    });
  });
});
