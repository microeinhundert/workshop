import { assert, layer } from '@effect/vitest';
import { printing, scriptedSpawner, type StartedProcess, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, Match, Option, Ref, Result, String, Struct } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { branchStatus } from '#src/features/work-saved/api/branch-status.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * What git prints about a branch that is there and has the given upstream, none where that is empty, for a count of its
 * commits printed as given.
 */
const gitAnswering = (count: string, upstream: string) => {
  return (line: string) => {
    return Match.value(line).pipe(
      Match.when(String.includes(' rev-parse '), () => {
        return printing('c0ffee\n');
      }),
      Match.when(String.includes(' for-each-ref '), () => {
        return printing(`${upstream}\n`);
      }),
      Match.when(String.includes(' rev-list '), () => {
        return printing(`${count}\n`);
      }),
      Match.orElse(() => {
        return printing('');
      }),
    );
  };
};

/**
 * How many commits of the branch `feature`, checked out in a working copy, its upstream lacks, or no remote has where
 * it is given an empty one, where git prints the count as given.
 */
const aheadPrinted = Effect.fnUntraced(function* (count: string, upstream: string) {
  const root = yield* temporaryDirectory();
  const started = yield* Ref.make<readonly StartedProcess[]>([]);

  yield* writeFiles(root, {
    '.git/HEAD': 'ref: refs/heads/feature\n',
  });

  const status = yield* branchStatus(
    {
      branch: 'feature',
      root,
    },
    {
      counted: true,
      markers: [],
    },
  ).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, gitAnswering(count, upstream))));

  return Option.map(status, Struct.get('ahead'));
});

layer(SESSION_STATE_LAYER)('the commits of a branch its upstream lacks', (it) => {
  it.effect.each([
    {
      ahead: 0,
      printed: '0',
    },
    {
      ahead: 12,
      printed: '12',
    },
  ])('are $ahead where git prints "$printed"', ({ ahead, printed }) => {
    return Effect.gen(function* () {
      const counted = yield* aheadPrinted(printed, 'refs/remotes/origin/feature');

      assert.deepStrictEqual(counted, Option.some(Result.succeed(ahead)));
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
      printed: '3 commits',
    },
    {
      printed: '',
    },
  ])('are not known where git prints "$printed", which is no count, and the status holds the failure', ({ printed }) => {
    return Effect.gen(function* () {
      const counted = yield* aheadPrinted(printed, 'refs/remotes/origin/feature');
      const { _tag, message } = yield* counted.pipe(Option.flatMap(Result.getFailure), Effect.fromOption);

      assert.strictEqual(_tag, 'GitReadFailed');
      assert.include(message, 'git rev-list --count refs/remotes/origin/feature..refs/heads/feature in ');
      assert.include(message, `it printed no count: "${printed}"`);
    });
  });

  it.effect('are those no remote has where the branch has no upstream', () => {
    return Effect.gen(function* () {
      const counted = yield* aheadPrinted('2', '');

      assert.deepStrictEqual(counted, Option.some(Result.succeed(2)));
    });
  });
});
