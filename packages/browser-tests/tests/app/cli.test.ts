import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, FileSystem, Path } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { fixtureSite } from '#tests/fixtures/fixture-site.ts';

/**
 * How long a run of the bin may take: Playwright starts the fixture site and Chromium.
 */
const RUN_DEADLINE = Duration.minutes(1);

/**
 * How long a case may run: the deadline, with room to spare.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.minutes(2));

/**
 * Runs the bin from the package's sources with the given arguments, in the given folder.
 */
const run = Effect.fn('run')(function* (root: string, args: readonly string[]) {
  const path = yield* Path.Path;
  const bin = path.join(import.meta.dirname, '..', '..', 'src', 'app', 'cli.ts');

  return yield* runBoundedProcess(
    ChildProcess.make('node', ['--no-warnings', bin, ...args], {
      cwd: root,
      env: {
        NODE_V8_COVERAGE: undefined,
      },
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
    RUN_DEADLINE,
  );
});

// A live clock, since a run is bounded by a real deadline.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('browser-tests bin', (it) => {
  it.effect(
    "exits with Playwright's code 1 and its report where a page throws, writing the results into the working directory",
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const site = yield* fixtureSite;
        const root = yield* temporaryDirectory();
        const result = yield* run(root, ['check', site.url, '--start', site.start, '--viewport', '390', '--page', '/throws']);

        const hasReport = yield* fileSystem.exists(path.join(root, 'browser-tests-results', 'report', 'index.html'));

        assert.include(result.stdout, 'page error: fixture failure');
        assert.strictEqual(result.exitCode, ChildProcessSpawner.ExitCode(1));
        assert.isTrue(hasReport);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'exits 2 on a command line without a URL',
    () => {
      return Effect.gen(function* () {
        const root = yield* temporaryDirectory();
        const result = yield* run(root, ['check']);

        assert.strictEqual(result.exitCode, ChildProcessSpawner.ExitCode(2));
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'exits 2 on a viewport width that is not above zero, before any page opens',
    () => {
      return Effect.gen(function* () {
        const root = yield* temporaryDirectory();
        const result = yield* run(root, ['check', 'http://localhost:8787', '--viewport', '0']);

        assert.strictEqual(result.exitCode, ChildProcessSpawner.ExitCode(2));
        assert.include(result.stderr, '--viewport');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'exits 2 where --help skips the checks, so a help text never reads as a pass',
    () => {
      return Effect.gen(function* () {
        const root = yield* temporaryDirectory();
        const result = yield* run(root, ['check', 'http://localhost:8787', '--help']);

        assert.strictEqual(result.exitCode, ChildProcessSpawner.ExitCode(2));
      });
    },
    CASE_TIMEOUT,
  );
});
