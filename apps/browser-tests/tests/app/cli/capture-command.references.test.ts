import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path, Schema } from 'effect';
import { Command } from 'effect/cli';

import { captureCommand, PERFORMANCE_FOLDER } from '#src/app/cli/capture-command.ts';
import { MODULES_FILE, ModuleSizesFileSchema } from '#src/features/capture/model/bundle-modules.ts';
import { SiteSpecs } from '#src/features/run/lib/site-specs.ts';
import { withPlaywright } from '#tests/helpers/fake-playwright.ts';
import { capturedHome, MODULE_SIZES, siteSpecsStub } from '#tests/helpers/site-specs-stub.ts';

/**
 * The `capture` command line, run on the given arguments, with the ffmpeg build installed.
 */
const capture = (args: readonly string[]) => {
  return withPlaywright(
    'installed',
    Command.runWith(captureCommand, {
      version: '0.0.0',
    })(args),
  );
};

/**
 * Reads the module sizes file a capture wrote.
 */
const decodeModuleSizes = Schema.decodeEffect(ModuleSizesFileSchema);

layer(NodeServices.layer)('Capture command, the layout of the browser references', (it) => {
  it.effect('writes the screenshots by state, and the budget and module sizes into performance/', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));

      yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const written = yield* fileSystem.readDirectory(folder);
      const performance = yield* fileSystem.readDirectory(path.join(folder, 'performance'));
      const isStateFolder = yield* fileSystem.exists(path.join(folder, 'screenshots', 'no-key'));

      assert.sameMembers([...written], ['performance', 'screenshots']);
      assert.sameMembers([...performance], ['budget', 'bundle-modules.json']);
      assert.isTrue(isStateFolder);
    });
  });

  it.effect('writes the module sizes of the bundle next to the budget', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));

      yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const sizes = yield* Effect.flatMap(fileSystem.readFileString(path.join(folder, PERFORMANCE_FOLDER, MODULES_FILE)), decodeModuleSizes);

      assert.deepStrictEqual(sizes, MODULE_SIZES);
    });
  });
});
