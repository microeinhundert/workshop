import { assert, describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Effect } from 'effect';

import { GitReads } from '#src/features/git/api/git-reads.ts';
import { GitReadFailed } from '#src/features/git/model/git-failures.ts';
import { countBeyond } from '#src/features/pull-request/api/branch-refs.ts';
import { scriptedGit } from '#tests/helpers/scripted-git.ts';

/**
 * The commits the branch `feature` has beyond `main`, in a working copy whose git answers the given reads.
 */
const countedFrom = (answers: { readonly [args in string]: string }) => {
  return countBeyond('/work/repository', 'main', 'feature').pipe(
    Effect.provideService(
      GitReads,
      scriptedGit({
        '/work/repository': answers,
      }),
    ),
  );
};

describe('the commits a tip has beyond a base', () => {
  it.effect.each([
    {
      counted: 0,
      printed: '0',
    },
    {
      counted: 12,
      printed: '12',
    },
  ])('are $counted where git prints "$printed"', ({ counted, printed }) => {
    return Effect.gen(function* () {
      const count = yield* countedFrom({
        'rev-list --count main..feature --': printed,
      });

      assert.strictEqual(count, counted);
    });
  });

  it.effect.each([
    {
      printed: '0x10',
    },
    {
      printed: '1e3',
    },
    {
      printed: ' 3',
    },
    {
      printed: '3 commits',
    },
    {
      printed: '',
    },
  ])('are not known where git prints "$printed", which is no count, and the read fails, naming it', ({ printed }) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        countedFrom({
          'rev-list --count main..feature --': printed,
        }),
      );

      deepStrictEqual(
        failure,
        GitReadFailed.make({
          asked: 'git rev-list --count main..feature -- in /work/repository',
          message: `git rev-list --count main..feature -- in /work/repository gave no answer: it printed no count: "${printed}"`,
          problem: `it printed no count: "${printed}"`,
        }),
      );
    });
  });

  it.effect('are not known where git refuses the count, and the read fails, naming it', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(countedFrom({}));

      deepStrictEqual(
        failure,
        GitReadFailed.make({
          asked: 'git rev-list --count main..feature -- in /work/repository',
          message: 'git rev-list --count main..feature -- in /work/repository gave no answer: it ended with an error',
          problem: 'it ended with an error',
        }),
      );
    });
  });
});
