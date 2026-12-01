import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

import { PERFORMANCE_FOLDER } from '#src/app/cli/capture-command.ts';
import { MODULES_FILE } from '#src/features/capture/model/bundle-modules.ts';
import { SiteSpecs } from '#src/features/run/lib/site-specs.ts';
import { capture, decodeModuleSizes } from '#tests/helpers/capture-cli.ts';
import { capturedHome, MODULE_SIZES, siteSpecsStub } from '#tests/helpers/site-specs-stub.ts';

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

  it.effect('removes the module sizes of an earlier capture on a capture of every state that measured none, so verify compares with no stale sizes', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();

      const siteSpecs = yield* siteSpecsStub(
        capturedHome([], {
          measuresModules: false,
        }),
      );

      const modulesFile = path.join(folder, PERFORMANCE_FOLDER, MODULES_FILE);

      yield* fileSystem.makeDirectory(path.dirname(modulesFile), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(modulesFile, '{"stale.ts": 1}');
      yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const kept = yield* fileSystem.exists(modulesFile);

      assert.isFalse(kept);
    });
  });
});
