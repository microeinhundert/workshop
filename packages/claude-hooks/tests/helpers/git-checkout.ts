import { runProcess } from '@studio/effect-kit';
import { temporaryDirectory, writeFiles } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, Path, pipe, String } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * Runs git in `cwd` with a fixed identity, so a commit needs no configuration, and returns its trimmed standard output.
 */
export const git = Effect.fnUntraced(function* (cwd: string, args: readonly string[]) {
  const { stdout } = yield* runProcess(
    ChildProcess.make('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args], {
      cwd,
      forceKillAfter: Duration.seconds(1),
      stdin: 'ignore',
    }),
  );

  return String.trim(stdout);
});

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
 * Gives the worktree an installed `node_modules` holding one file of `bytes` characters.
 */
export const installModules = (worktree: string, bytes: number) => {
  return writeFiles(worktree, {
    'node_modules/pkg/index.js': pipe('x', String.repeat(bytes)),
  });
};
