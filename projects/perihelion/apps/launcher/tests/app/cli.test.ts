import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, FileSystem, Path, String } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * How long the case may take, whose command line starts a process of its own.
 */
const CASE_TIMEOUT = Duration.seconds(30);

layer(NodeServices.layer)('The command line of the Launcher', (it) => {
  it.effect(
    'creates a key as a program of its own, and prints the public key alone',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const folder = yield* temporaryDirectory();
        const key = path.join(folder, 'key');

        const { exitCode, stderr, stdout } = yield* runProcess(
          ChildProcess.make('node', [path.join(import.meta.dirname, '..', '..', 'src', 'app', 'cli.ts'), 'create-key', '--private-key', key], {
            extendEnv: true,
            forceKillAfter: PROCESS_GRACE,
            stdin: 'ignore',
          }),
        );

        const privateText = yield* fileSystem.readFileString(key);

        assert.strictEqual(exitCode, 0);
        assert.strictEqual(stderr, '');
        assert.match(stdout, /^[A-Za-z0-9+/]{43}=\n$/u);
        assert.notInclude(stdout, String.trim(privateText));
      });
    },
    Duration.toMillis(CASE_TIMEOUT),
  );
});
