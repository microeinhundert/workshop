import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, FileSystem, Option, Path, type PlatformError, Struct } from 'effect';
import { TestConsole } from 'effect/testing';

import { shippedWorkflow } from '#src/shared/api/shipped-workflow.ts';
import { releasedWorld } from '#tests/helpers/lane-scenario.ts';
import { setup } from '#tests/helpers/setup-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * The line `setup` prints where it wrote the workflow's copy.
 */
const WROTE = 'Wrote the workflow the installed release-kit ships to `.github/workflows/release-kit.yml`: commit it, and call it from the thin workflow as `uses: ./.github/workflows/release-kit.yml`.';

/**
 * How a case leaves the repository's copy of the workflow before `setup` runs.
 */
interface CopyCase {
  readonly change: (fileSystem: FileSystem.FileSystem, file: string) => Effect.Effect<void, PlatformError.PlatformError>;
  readonly copy: string;
}

/**
 * The copies `setup` replaces: none, and one that differs from the workflow release-kit ships.
 */
const COPY_CASES: readonly CopyCase[] = [
  {
    change: (fileSystem, file) => {
      return fileSystem.remove(file);
    },
    copy: 'without a copy',
  },
  {
    change: (fileSystem, file) => {
      return fileSystem.writeFileString(file, 'name: release-kit\n');
    },
    copy: 'whose copy differs',
  },
];

// A test console per case, so each reads only what its own run printed.
layer(SCENARIO_SERVICES, {
  buildPerTest: true,
})("release-kit setup of the workflow's copy", (it) => {
  it.effect.each(COPY_CASES)('writes the workflow it ships into a repository $copy, saying so, and a second run writes nothing', ({ change }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { configFile, world } = yield* releasedWorld(['1.2.0']);
      const file = path.join(path.dirname(configFile), '.github', 'workflows', 'release-kit.yml');
      yield* change(fileSystem, file);

      const exit = yield* setup(world, configFile);
      const lines = yield* TestConsole.logLines;
      const written = yield* fileSystem.readFileString(file);
      const shipped = yield* shippedWorkflow();

      assert.isTrue(Exit.isSuccess(exit), String(exit));
      assert.include(lines, WROTE);
      assert.strictEqual(written, shipped);

      const second = yield* setup(world, configFile);
      const again = yield* TestConsole.logLines;

      assert.isTrue(Exit.isSuccess(second), String(second));

      const wrote = Array.filter(again, (line) => {
        return line === WROTE;
      });

      assert.lengthOf(wrote, 1);
    });
  });

  it.effect('fails where it cannot write the copy, naming the file and the fix', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { configFile, world } = yield* releasedWorld(['1.2.0']);
      const file = path.join(path.dirname(configFile), '.github', 'workflows', 'release-kit.yml');
      yield* fileSystem.remove(file);
      // A link to a file in a folder that does not exist: it reads as no copy, and writing through it fails.
      yield* fileSystem.symlink(path.join(path.dirname(configFile), 'missing', 'release-kit.yml'), file);

      const exit = yield* setup(world, configFile);

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(exit), Struct.get('_tag')), Option.some('WorkflowCopyFailed'));
      assert.include(String(exit), `cannot write its workflow to ${file}`);
    });
  });
});
