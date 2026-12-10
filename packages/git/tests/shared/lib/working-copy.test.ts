import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Clock, Duration, Effect, FileSystem, Option, Path, type PlatformError, type Scope, Struct } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { GitFailed, GitRefused } from '#src/shared/lib/git-failures.ts';
import { gitFind, gitRead, gitRun, gitRunWithin, gitStdout, gitText, originUrl } from '#src/shared/lib/working-copy.ts';
import { DEADLINE, repository } from '#tests/helpers/working-copy-repository.ts';

/**
 * The environment that cuts a git off from the machine's configuration, as test-kit's hermetic `git` does for its own
 * calls: an empty global configuration, no system configuration, none given in variables, and no variable that points
 * it at another repository, work tree or index.
 */
const hermeticEnvironment = (globalConfig: string) => {
  return {
    GIT_COMMON_DIR: undefined,
    GIT_CONFIG_COUNT: '0',
    GIT_CONFIG_GLOBAL: globalConfig,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_PARAMETERS: undefined,
    GIT_DIR: undefined,
    GIT_INDEX_FILE: undefined,
    GIT_PREFIX: undefined,
    GIT_WORK_TREE: undefined,
  };
};

/**
 * Runs the code under test with a spawner that starts every command in the hermetic environment, so that a machine that
 * rewrites remote URLs (`url.<base>.insteadOf`) does not change what a read gives.
 */
const isolatedFromMachineConfiguration = Effect.fnUntraced(function* <Success, Failure>(
  effect: Effect.Effect<Success, Failure, ChildProcessSpawner.ChildProcessSpawner>,
): Effect.fn.Return<Success, Failure | PlatformError.PlatformError, ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Scope.Scope> {
  const fileSystem = yield* FileSystem.FileSystem;
  const globalConfig = yield* fileSystem.makeTempFileScoped();
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const hermetic = ChildProcessSpawner.make((command) => {
    if (!ChildProcess.isStandardCommand(command)) {
      return childProcessSpawner.spawn(command);
    }

    return childProcessSpawner.spawn(
      ChildProcess.make(command.command, command.args, {
        ...command.options,
        env: Struct.assign(
          {
            ...command.options.env,
          },
          hermeticEnvironment(globalConfig),
        ),
      }),
    );
  });

  return yield* effect.pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, hermetic));
}, Effect.scoped);

// A live clock, since the deadline of a bounded process only a real clock fires.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('WorkingCopy', (it) => {
  it.effect('run gives the exit code and outputs of a git that refuses, without failing', () => {
    return Effect.gen(function* () {
      const root = yield* repository();

      const ran = yield* gitRun(root, ['rev-parse', '--verify', 'no-such-ref'], DEADLINE);

      assert.notStrictEqual(ran.exitCode, ChildProcessSpawner.ExitCode(0));
      assert.include(ran.stderr, 'fatal');
    });
  });

  it.effect('run reads with no optional locks and no credential prompt', () => {
    return Effect.gen(function* () {
      const root = yield* repository();

      const ran = yield* gitRun(root, ['-c', 'alias.environment=!env', 'environment'], DEADLINE);

      assert.include(ran.stdout, 'GIT_OPTIONAL_LOCKS=0');
      assert.include(ran.stdout, 'GIT_TERMINAL_PROMPT=0');

      const written = yield* gitRunWithin(root, ['-c', 'alias.environment=!env', 'environment'], {
        deadline: DEADLINE,
        grace: Duration.seconds(5),
      });

      assert.include(written.stdout, 'GIT_TERMINAL_PROMPT=0');
    });
  });

  it.effect('gitRunWithin kills a git that ignores the stop after the grace it is given, not after the default one', () => {
    return Effect.gen(function* () {
      const root = yield* repository();
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const hook = path.join(root, '.git', 'hooks', 'post-checkout');

      yield* fileSystem.writeFileString(hook, "#!/bin/sh\ntrap '' TERM\nwhile :; do sleep 1; done\n", {
        mode: 0o755,
      });

      const started = yield* Clock.currentTimeMillis;

      const failure = yield* Effect.flip(
        gitRunWithin(root, ['checkout', '--quiet', '-b', 'other'], {
          deadline: Duration.millis(300),
          grace: Duration.millis(2500),
        }),
      );

      const elapsed = (yield* Clock.currentTimeMillis) - started;

      assert.strictEqual(failure.reason._tag, 'ProcessTimedOut');
      assert.isAtLeast(elapsed, 2500);
    });
  });

  it.effect('run fails as timed out, naming the deadline, when git outlasts it', () => {
    return Effect.gen(function* () {
      const root = yield* repository();

      const failure = yield* Effect.flip(gitRun(root, ['rev-parse', 'HEAD'], Duration.zero));

      assert.instanceOf(failure, GitFailed);
      assert.strictEqual(failure.reason._tag, 'ProcessTimedOut');
      assert.include(failure.message, 'took longer than 0');
    });
  });

  it.effect('run fails as not started when the folder does not exist', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const failure = yield* Effect.flip(gitRun(`${root}/missing`, ['rev-parse', 'HEAD'], DEADLINE));

      assert.strictEqual(failure.reason._tag, 'ProcessNotStarted');
      assert.deepStrictEqual(failure.args, ['rev-parse', 'HEAD']);
      assert.strictEqual(failure.folder, `${root}/missing`);
    });
  });

  it.effect('text gives the trimmed output, and stdout the output as written', () => {
    return Effect.gen(function* () {
      const root = yield* repository();
      const expected = yield* git(root, ['rev-parse', 'HEAD']);

      const trimmed = yield* gitText(root, ['rev-parse', 'HEAD'], DEADLINE);
      const written = yield* gitStdout(root, ['rev-parse', 'HEAD'], DEADLINE);

      assert.strictEqual(trimmed, expected);
      assert.strictEqual(written, `${expected}\n`);
    });
  });

  it.effect('text fails with the command, the folder and git’s message, and a refusal that names the exit code, outside a repository', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      const failure = yield* Effect.flip(gitText(folder, ['rev-parse', 'HEAD'], DEADLINE));

      assert.include(failure.message, `git rev-parse HEAD in ${folder}: exit 128`);
      assert.include(failure.message, 'not a git repository');
      assert.instanceOf(failure.reason, GitRefused);
      assert.strictEqual(failure.reason.exitCode, 128);
      assert.include(failure.reason.stderr, 'not a git repository');
    });
  });

  it.effect('read gives the output without its final line break, and none for a git that exits with an error', () => {
    return Effect.gen(function* () {
      const root = yield* repository();

      const answered = yield* gitRead(root, ['rev-parse', '--abbrev-ref', 'HEAD'], DEADLINE);
      const refused = yield* gitRead(root, ['rev-parse', '--verify', 'no-such-ref'], DEADLINE);

      assert.deepStrictEqual(answered, Option.some('main'));
      assert.deepStrictEqual(refused, Option.none());
    });
  });

  it.effect('gitFind gives the output of a git that exits 0, none for exit code 1, and fails for any other exit code', () => {
    return Effect.gen(function* () {
      const root = yield* repository();
      const outside = yield* temporaryDirectory();
      const expected = yield* git(root, ['rev-parse', 'HEAD']);

      const found = yield* gitFind(root, ['rev-parse', '--verify', '--quiet', 'HEAD'], DEADLINE);
      const absent = yield* gitFind(root, ['rev-parse', '--verify', '--quiet', 'no-such-ref'], DEADLINE);
      const failure = yield* Effect.flip(gitFind(outside, ['rev-parse', '--verify', '--quiet', 'HEAD'], DEADLINE));

      assert.deepStrictEqual(found, Option.some(expected));
      assert.deepStrictEqual(absent, Option.none());
      assert.instanceOf(failure.reason, GitRefused);
      assert.strictEqual(failure.reason.exitCode, 128);
    });
  });

  it.effect('originUrl gives the origin remote as configured, whatever the machine’s own git configuration rewrites, and none where there is none', () => {
    return Effect.gen(function* () {
      const root = yield* repository();

      const read = isolatedFromMachineConfiguration(originUrl(root, DEADLINE));

      const before = yield* read;
      yield* git(root, ['remote', 'add', 'origin', 'git@github.com:acme/widgets.git']);
      const after = yield* read;

      assert.deepStrictEqual(before, Option.none());
      assert.deepStrictEqual(after, Option.some('git@github.com:acme/widgets.git'));
    });
  });
});
