import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

import { SCREENSHOTS_FOLDER } from '#src/app/cli/capture-command.ts';
import { MODULES_FILE } from '#src/features/capture/model/bundle-modules.ts';
import { BUNDLE_FILE } from '#src/features/capture/model/performance-budget.ts';
import { SiteSpecs } from '#src/features/run/lib/site-specs.ts';
import { budgetFolder, capture, decodeModuleSizes, performanceFolder, statesFolder } from '#tests/helpers/capture-cli.ts';
import { capturedHome, MODULE_SIZES, siteSpecsStub } from '#tests/helpers/site-specs-stub.ts';
import { toolFailureMessage } from '#tests/helpers/tool-failure.ts';

layer(NodeServices.layer)('Capture command with --bundle-only', (it) => {
  it.effect('writes with --bundle-only the measured bundle totals and module sizes, and leaves the screenshots and every state file as they were', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));
      const bundleFile = path.join(budgetFolder(path, folder), BUNDLE_FILE);
      const libraryFile = path.join(statesFolder(path, folder), 'library.json');
      const modulesFile = path.join(performanceFolder(path, folder), MODULES_FILE);
      const keptScreenshot = path.join(folder, SCREENSHOTS_FOLDER, 'no-key', 'kept.png');

      yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const bundle = yield* fileSystem.readFileString(bundleFile);

      yield* fileSystem.writeFileString(bundleFile, 'stale');
      yield* fileSystem.writeFileString(libraryFile, 'not touched');
      yield* fileSystem.writeFileString(keptScreenshot, 'kept');
      yield* fileSystem.remove(modulesFile);
      yield* capture(['--out', folder, '--bundle-only']).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const bundleAfter = yield* fileSystem.readFileString(bundleFile);
      const library = yield* fileSystem.readFileString(libraryFile);
      const screenshot = yield* fileSystem.readFileString(keptScreenshot);
      const sizes = yield* Effect.flatMap(fileSystem.readFileString(modulesFile), decodeModuleSizes);

      assert.strictEqual(bundleAfter, bundle);
      assert.strictEqual(library, 'not touched');
      assert.strictEqual(screenshot, 'kept');
      assert.deepStrictEqual(sizes, MODULE_SIZES);
    });
  });

  it.effect('fails with --bundle-only, before any spec runs, when the folder holds no bundle totals it could replace', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* fileSystem.makeTempDirectoryScoped();

      const siteSpecs = yield* siteSpecsStub(() => {
        return Effect.die('no spec should run');
      });

      const message = yield* toolFailureMessage(capture(['--out', folder, '--bundle-only']).pipe(Effect.provideService(SiteSpecs, siteSpecs)));

      assert.include(message, '--bundle-only replaces the bundle totals of an earlier capture');
    });
  });
});
