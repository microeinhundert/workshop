import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { git } from '@microeinhundert/git/testing';
import { Array, Effect, FileSystem, pipe, String } from 'effect';
import { ChildProcess } from 'effect/process';

import type { StopInput } from '#src/features/session/lib/stop-check.ts';
import { recordTouch } from '#src/features/session/lib/touches.ts';

/**
 * The file a hostile branch name creates in the folder of the shell that runs it as syntax.
 */
const MARKER = 'marker';

/**
 * Branch names git takes whose characters a shell or `git push` would read as something else than a name, each with
 * what they are. A command in one of them creates {@link MARKER}, its space written `${IFS}`, since git takes none.
 */
export const HOSTILE_BRANCHES = [
  {
    name: `feature/$(touch\${IFS}${MARKER})`,
    what: 'a command substitution',
  },
  {
    name: `feature/\`touch\${IFS}${MARKER}\``,
    what: 'a pair of backticks',
  },
  {
    name: `feature/x;touch\${IFS}${MARKER}`,
    what: 'a semicolon',
  },
  {
    name: `feature/it's;touch\${IFS}${MARKER};'`,
    what: 'single quotes',
  },
  {
    name: '--mirror',
    what: 'a leading dash',
  },
  {
    name: '+feature/x',
    what: 'a leading plus, which forces the push of another branch',
  },
];

/**
 * Starts a branch of any name at `HEAD` and checks it out, as `git checkout -b` does for the names it takes.
 */
export const startBranch = Effect.fnUntraced(function* (root: string, name: string) {
  yield* git(root, ['update-ref', `refs/heads/${name}`, 'HEAD']);
  yield* git(root, ['symbolic-ref', 'HEAD', `refs/heads/${name}`]);
});

/**
 * The refs of a repository, each with its commit.
 */
const refsOf = (repository: string) => {
  return Effect.map(git(repository, ['for-each-ref', '--format=%(refname) %(objectname)']), String.split('\n'));
};

/**
 * Starts a branch of any name ({@link startBranch}) that the session of the given stop touched.
 */
export const touchedBranch = Effect.fnUntraced(function* (root: string, name: string, stop: StopInput) {
  yield* startBranch(root, name);
  yield* recordTouch(stop, root);
});

/**
 * Runs the `git push` a message prints in the given clone, as an agent that copies the line into a shell does: the
 * refs of `origin` it changed, each with its commit, and whether it ran a command of a hostile name.
 */
export const runPrintedPush = Effect.fnUntraced(function* (message: string, { origin, root }: { readonly origin: string; readonly root: string }) {
  const fileSystem = yield* FileSystem.FileSystem;
  const before = yield* refsOf(origin);

  const line = yield* pipe(
    message,
    String.match(/git push .*$/mu),
    Effect.fromOption,
    Effect.map(([command]) => {
      return command;
    }),
  );

  yield* runProcess(
    ChildProcess.make('sh', ['-c', line], {
      cwd: root,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  const after = yield* refsOf(origin);

  return {
    pushed: Array.difference(after, before),
    ranName: yield* fileSystem.exists(`${root}/${MARKER}`),
  };
});
