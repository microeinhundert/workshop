import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, Path, Stream, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * How long the lint run gets to stop before it is killed.
 */
const LINT_SHUTDOWN_GRACE = Duration.seconds(5);

/**
 * Everything a stream of the lint run's output carried, as text.
 */
const collectText = (stream: ChildProcessSpawner.ChildProcessHandle['stdout']) => {
  return stream.pipe(Stream.decodeText, Stream.mkString);
};

/**
 * Exit code and printed output of a lint run through the effect-tsgo wrapper from the repository root, on one file of
 * this package named from the root.
 */
const rootLintRun = Effect.fn('rootLintRun')(function* () {
  const path = yield* Path.Path;
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const handle = yield* childProcessSpawner.spawn(
    ChildProcess.make('effect-tsgo', ['--tsrs-lint', 'vp', 'lint', 'packages/oxlint-config/src/app/studio-lint.ts'], {
      cwd: path.resolve('../..'),
      forceKillAfter: LINT_SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );

  const [stdout, stderr] = yield* Effect.all([collectText(handle.stdout), collectText(handle.stderr)], {
    concurrency: 2,
  });

  const exitCode = yield* handle.exitCode;

  return {
    exitCode,
    output: String.concat(stdout, stderr),
  };
}, Effect.scoped);

layer(NodeServices.layer)('refuseRootLint', (it) => {
  it.effect(
    "fails a lint run from the repository root, which has no lint configuration, naming the command that applies the package's rules",
    () => {
      return Effect.gen(function* () {
        const run = yield* rootLintRun();

        assert.notStrictEqual(run.exitCode, ChildProcessSpawner.ExitCode(0), run.output);
        assert.include(run.output, 'npm run -s lint --prefix <package folder> -- <files>');
      });
    },
    60_000,
  );
});
