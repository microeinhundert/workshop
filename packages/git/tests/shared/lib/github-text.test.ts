import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Option, Path } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { ghText } from '#src/shared/lib/github-text.ts';
import { temporaryDirectory } from '#tests/helpers/temporary-directory.ts';
import { DEADLINE } from '#tests/helpers/working-copy-repository.ts';

/**
 * Calls `gh` with the input `hello`, where a program of this shell script
 * stands in for it: gives what it printed, or how it failed.
 */
const callWith = Effect.fnUntraced(function* (script: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const folder = yield* temporaryDirectory();
  const program = path.join(folder, 'gh');

  yield* fileSystem.writeFileString(program, `#!/bin/sh\n${script}\n`);
  yield* fileSystem.chmod(program, 0o755);

  const standIn = ChildProcessSpawner.make((command) => {
    if (ChildProcess.isStandardCommand(command)) {
      return childProcessSpawner.spawn(ChildProcess.make(program, command.args, command.options));
    }

    return childProcessSpawner.spawn(command);
  });

  return yield* ghText(
    {
      args: ['api', 'user'],
      input: 'hello',
    },
    {
      deadline: DEADLINE,
      refusal: 'The user could not be read',
    },
  ).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, standIn));
});

// A live clock, since the deadline of a bounded process only a real clock fires.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('ghText', (it) => {
  it.effect('hands over the arguments and the input, and gives what GitHub answers', () => {
    return Effect.gen(function* () {
      const text = yield* callWith('echo "$*: $(cat)"');

      assert.strictEqual(text, 'api user: hello\n');
    });
  });

  it.effect("fails in the caller's words, with both outputs, where GitHub refuses", () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(callWith('cat > /dev/null; echo "{}"; echo "HTTP 403" >&2; exit 4'));

      assert.deepInclude(failure, {
        message: 'The user could not be read: gh failed with exit code 4.',
        output: '{}\nHTTP 403\n',
      });
    });
  });

  it.effect('fails where a signal ends the program', () => {
    return Effect.gen(function* () {
      const failure = yield* callWith('kill -9 $$').pipe(Effect.flip, Effect.option);

      assert.isTrue(Option.isSome(failure));
    });
  });
});
