import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { unspawnableSpawner } from '@microeinhundert/test-kit/shared/lib/scripted-processes.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, FileSystem, Option, Path } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { targetIgnoreWarning } from '#src/features/rules/api/target-ignore.ts';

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
});
