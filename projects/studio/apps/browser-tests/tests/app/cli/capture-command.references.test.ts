import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

import { SiteSpecs } from '#src/features/run/lib/site-specs.ts';
import { capture } from '#tests/helpers/capture-cli.ts';
import { capturedHome, siteSpecsStub } from '#tests/helpers/site-specs-stub.ts';

layer(NodeServices.layer)('Capture command, the layout of the browser references', (it) => {
  it.effect('writes the screenshots by state and nothing else', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));

      yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const written = yield* fileSystem.readDirectory(folder);
      const isStateFolder = yield* fileSystem.exists(path.join(folder, 'screenshots', 'no-key'));

      assert.sameMembers([...written], ['screenshots']);
      assert.isTrue(isStateFolder);
    });
  });
});
