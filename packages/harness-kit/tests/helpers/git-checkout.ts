import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { ByteSize, Effect, Path, pipe, String } from 'effect';

/**
 * A temporary git repository with two commits, removed with the scope, and a linked worktree below
 * `.claude/worktrees/agent` as the harness places it: `behind` starts at the first commit, otherwise at the second, the
 * main checkout's HEAD.
 */
export const repositoryWithWorktree = Effect.fnUntraced(function* (behind: boolean) {
  const path = yield* Path.Path;
  const main = yield* temporaryDirectory();
  const worktree = path.join(main, '.claude', 'worktrees', 'agent');

  yield* git(main, ['init', '--quiet']);
  yield* git(main, ['commit', '--quiet', '--allow-empty', '-m', 'first']);
  const first = yield* git(main, ['rev-parse', 'HEAD']);
  yield* git(main, ['commit', '--quiet', '--allow-empty', '-m', 'second']);
  const second = yield* git(main, ['rev-parse', 'HEAD']);

  yield* git(main, ['worktree', 'add', '--quiet', '--detach', worktree, behind ? first : second]);

  return {
    first,
    main,
    second,
    worktree,
  };
});

/**
 * Gives the worktree an installed `node_modules` holding one file of the given size, in one-byte characters.
 */
export const installModules = (worktree: string, size: ByteSize.ByteSize) => {
  return writeFiles(worktree, {
    'node_modules/pkg/index.js': pipe('x', String.repeat(ByteSize.toNumberUnsafe(size))),
  });
};
