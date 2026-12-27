import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, FileSystem, Path, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { workspaceRoot } from '#src/features/lint-runs/lib/workspace-root.ts';
import { strayCommentLines } from '#src/shared/lib/stylesheet-comments.ts';
import { toolRun } from '#tests/helpers/tool-run.ts';

/**
 * How long `git ls-files` gets to stop once the test is interrupted.
 */
const GIT_SHUTDOWN_GRACE = Duration.seconds(2);

/**
 * The folders whose stylesheets this package's `turbo.json` adds to the inputs of its `test` task, so a change to one
 * of them reruns this check: the `.storybook/`, the `src/` and
 * the `tests/fixtures/` of every package, shared or of a project.
 */
const HASHED_STYLESHEET = /^(?:projects\/[^/]+\/)?(?:apps|packages)\/[^/]+\/(?:\.storybook|src|tests\/fixtures)\//u;

/**
 * The paths of every stylesheet git tracks, from the repository root.
 */
const trackedStylesheets = Effect.fn('trackedStylesheets')(function* (root: string) {
  const run = yield* toolRun(
    ChildProcess.make('git', ['ls-files', '--', '*.css'], {
      cwd: root,
      forceKillAfter: GIT_SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );

  assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(0), run.stderr);

  return String.split(run.stdout, '\n');
});

/**
 * Each comment of a stylesheet that does not take the form of a TypeScript doc comment, as `<path>:<line>`.
 */
const strayComments = Effect.fn('strayComments')(function* (root: string, stylesheet: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const css = yield* fileSystem.readFileString(path.join(root, stylesheet));

  return Array.map(strayCommentLines(css), (line) => {
    return `${stylesheet}:${line}`;
  });
});

/**
 * Whether git tracks a stylesheet outside the folders the `test` task hashes.
 */
const isUnhashed = (stylesheet: string): boolean => {
  return !HASHED_STYLESHEET.test(stylesheet);
};

layer(NodeServices.layer)('stylesheet comments of the workspace', (it) => {
  it.effect('take the form of a TypeScript doc comment in every stylesheet git tracks, each in a folder the test task hashes', () => {
    return Effect.gen(function* () {
      const root = yield* workspaceRoot(import.meta.dirname);
      const listed = yield* trackedStylesheets(root);
      const stylesheets = Array.filter(listed, String.isNonEmpty);

      const stray = yield* Effect.forEach(
        stylesheets,
        (stylesheet) => {
          return strayComments(root, stylesheet);
        },
        {
          concurrency: 'unbounded',
        },
      );

      assert.isNotEmpty(stylesheets);
      assert.deepStrictEqual(Array.flatten(stray), []);
      assert.deepStrictEqual(Array.filter(stylesheets, isUnhashed), []);
    });
  });
});
