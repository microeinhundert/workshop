import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, FileSystem, Path, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { spawnedBinEnv } from '#tests/helpers/spawned-bin-env.ts';

/**
 * How long a build may take here: starting Node on the sources and npm takes a second or two, far below it.
 */
const RUN_DEADLINE = Duration.seconds(20);

/**
 * How long a case may run: the deadline, with room to spare.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(40));

/**
 * A build release-kit runs: a script of a manifest, or a Pages site.
 */
type Build = 'script' | 'site';

/**
 * Builds with a shell command in a process of its own (`build-program.ts`), as a script of a
 * manifest or as a site's turbo task, for which the repository's `turbo` is the command itself; what
 * reached the process's two outputs, or a failure where it had not ended by {@link RUN_DEADLINE}.
 */
const builtWith = Effect.fnUntraced(function* (build: Build, command: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const folder = yield* temporaryDirectory({
    'dist/index.html': 'built',
    'node_modules/.bin/turbo': `#!/bin/sh\n${command}\n`,
    'package.json': {
      name: '@acme/widgets',
      scripts: {
        compile: command,
      },
    },
  });

  yield* fileSystem.chmod(path.join(folder, 'node_modules/.bin/turbo'), 0o755);

  const program = path.join(import.meta.dirname, '..', '..', 'helpers', 'build-program.ts');

  const run = yield* runBoundedProcess(
    ChildProcess.make('node', ['--no-warnings', program, build, folder], {
      env: {
        GITHUB_ACTIONS: undefined,
        RELEASE_KIT_BUILD_ENDS: undefined,
        ...spawnedBinEnv(),
      },
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
    RUN_DEADLINE,
  );

  assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(0));

  return {
    log: run.stderr,
    result: String.trim(run.stdout),
  };
});

layer(NodeServices.layer)('What a build prints and leaves behind', (it) => {
  it.effect.each<{
    readonly build: Build;
    readonly line: string;
    readonly title: string;
  }>([
    {
      build: 'script',
      line: 'npm run --silent -- compile',
      title: 'a script',
    },
    {
      build: 'site',
      line: 'npx --no-install turbo run build --filter=@acme/site',
      title: 'a site',
    },
  ])(
    'writes all $title prints to standard error, and points there where it fails',
    ({ build, line }) => {
      return Effect.gen(function* () {
        const { log, result } = yield* builtWith(build, 'echo an error; echo a warning >&2; exit 3');

        assert.strictEqual(log, 'an error\na warning\n');
        assert.strictEqual(result, `\`${line}\` exited with 3. Anything it printed is above.`);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'keeps what a script printed before a signal ended it',
    () => {
      return Effect.gen(function* () {
        const { log, result } = yield* builtWith('script', 'echo compiling; kill -KILL $PPID; sleep 5');

        assert.strictEqual(log, 'compiling\n');
        assert.strictEqual(result, '`npm run --silent -- compile` was stopped by SIGKILL before it finished. Anything it printed is above.');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect.each<{
    readonly build: Build;
    readonly title: string;
  }>([
    {
      build: 'script',
      title: 'a script',
    },
    {
      build: 'site',
      title: 'a site',
    },
  ])(
    'ends with $title that leaves a helper running',
    ({ build }) => {
      return Effect.gen(function* () {
        const { log, result } = yield* builtWith(build, 'sleep 120 & echo compiled');

        assert.strictEqual(log, 'compiled\n');
        assert.strictEqual(result, 'built');
      });
    },
    CASE_TIMEOUT,
  );
});
