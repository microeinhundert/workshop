import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { dyingFileSystem, temporaryDirectory, unspawnableSpawner } from '@microeinhundert/test-kit';
import { Array, Deferred, Duration, Effect, Exit, Fiber, FileSystem, Option, Path, pipe, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { targetIgnoreWarning } from '#src/features/rules/api/target-ignore.ts';
import { capturedLogs } from '#tests/helpers/captured-logs.ts';

/**
 * Runs the effect with a spawner that cannot start a git that asks `check-ignore`; every other command runs for real.
 */
const withoutCheckIgnore = Effect.updateService(ChildProcessSpawner.ChildProcessSpawner, (spawner) => {
  return ChildProcessSpawner.make((command) => {
    if (ChildProcess.isStandardCommand(command) && Array.contains(command.args, 'check-ignore')) {
      return unspawnableSpawner.spawn(command);
    }

    return spawner.spawn(command);
  });
});

/**
 * The platform file system, except that writing a file is the given effect.
 */
const writingAs = Effect.fnUntraced(function* (writing: FileSystem.FileSystem['writeFileString']) {
  const fileSystem = yield* FileSystem.FileSystem;

  const replaced: FileSystem.FileSystem = {
    ...fileSystem,
    writeFileString: writing,
  };

  return replaced;
});

layer(NodeServices.layer)('targetIgnoreWarning', (it) => {
  it.effect('says nothing, and adds nothing to the exclude file, where git cannot be run: the rules still sync', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      const warning = yield* targetIgnoreWarning(folder, '.claude/rules', 'info-exclude').pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, unspawnableSpawner));

      assert.deepStrictEqual(warning, Option.none());
    });
  });

  it.effect('leaves the exclude file alone and warns of nothing where git cannot tell whether it ignores the target', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* temporaryDirectory();
      yield* git(folder, ['init', '--quiet']);

      const warning = yield* targetIgnoreWarning(folder, '.claude/rules', 'info-exclude').pipe(withoutCheckIgnore);
      const exclude = path.join(folder, '.git', 'info', 'exclude');
      const text = yield* fileSystem.readFileString(exclude);

      assert.deepStrictEqual(warning, Option.none());
      assert.notInclude(text, '.claude/rules');
    });
  });

  it.effect('logs a warning naming the defect when writing the exclude file dies, and still names the line to add to .gitignore', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      yield* git(folder, ['init', '--quiet']);

      const dying = yield* writingAs(dyingFileSystem('writeFileString', 'the disk is gone').writeFileString);
      const { lines, value: warning } = yield* capturedLogs(targetIgnoreWarning(folder, '.claude/rules', 'info-exclude').pipe(Effect.provideService(FileSystem.FileSystem, dying)));

      assert.isTrue(
        Array.some(lines, (line) => {
          return pipe(line, String.includes('exclude_file_append_died')) && pipe(line, String.includes('the disk is gone'));
        }),
      );

      assert.deepStrictEqual(Option.map(warning, String.includes('add `/.claude/rules/` to the repository')), Option.some(true));
    });
  });
});

layer(NodeServices.layer, {
  excludeTestServices: true,
})('targetIgnoreWarning on the live clock', (it) => {
  it.effect('ends interrupted, not with the warning, when the fiber is interrupted while the exclude file is written and the write dies on its way out', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      yield* git(folder, ['init', '--quiet']);

      const writing = yield* Deferred.make<void>();

      const crashing = yield* writingAs(() => {
        return Deferred.succeed(writing, undefined).pipe(
          Effect.andThen(Effect.never),
          Effect.onInterrupt(() => {
            return Effect.die('the disk vanished mid-write');
          }),
        );
      });

      const { lines, value: exit } = yield* capturedLogs(
        Effect.gen(function* () {
          const fiber = yield* targetIgnoreWarning(folder, '.claude/rules', 'info-exclude').pipe(Effect.provideService(FileSystem.FileSystem, crashing), Effect.forkChild);

          yield* Deferred.await(writing).pipe(
            Effect.timeoutOrElse({
              duration: Duration.seconds(10),
              orElse: () => {
                return Effect.die('the exclude file was never written: the gate of the test, the write that signals it, was not reached');
              },
            }),
          );

          yield* Fiber.interrupt(fiber);

          return yield* Fiber.await(fiber);
        }),
      );

      assert.isTrue(Exit.hasInterrupts(exit));

      assert.isFalse(
        Array.some(lines, (line) => {
          return pipe(line, String.includes('exclude_file_append_died'));
        }),
      );
    });
  });
});
