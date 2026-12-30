import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { commandLineRuns, temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, FileSystem, Path, String } from 'effect';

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

        const { exitCode, stderr, stdout } = yield* commandLineRuns(import.meta.dirname)(['create-key', '--private-key', key]);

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
