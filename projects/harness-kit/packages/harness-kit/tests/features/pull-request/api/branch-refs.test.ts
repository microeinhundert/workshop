import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { GitReads } from '#src/features/git/api/git-reads.ts';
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
    {
      counted: 0,
      printed: '0x10',
    },
    {
      counted: 0,
      printed: '1e3',
    },
    {
      counted: 0,
      printed: ' 3',
    },
    {
      counted: 0,
      printed: '3 commits',
    },
    {
      counted: 0,
      printed: '',
    },
  ])('are $counted where git prints "$printed"', ({ counted, printed }) => {
    return Effect.gen(function* () {
      const count = yield* countedFrom({
        'rev-list --count main..feature --': printed,
      });

      assert.strictEqual(count, counted);
    });
  });

  it.effect('are 0 where git knows one of the two not', () => {
    return Effect.gen(function* () {
      const count = yield* countedFrom({});

      assert.strictEqual(count, 0);
    });
  });
});
