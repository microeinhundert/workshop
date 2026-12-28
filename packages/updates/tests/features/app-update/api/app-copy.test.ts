import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, Struct } from 'effect';

import { copyApp } from '#src/features/app-update/api/app-copy.ts';
import { LibraryFolder } from '#src/features/install/model/library-folder.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';
import { CODESIGN, ran, sealedApp } from '#tests/helpers/sealed-app.ts';

/**
 * The mark a browser leaves on what it downloads.
 */
const QUARANTINE = 'com.apple.quarantine';

/**
 * The program that lists and sets the marks of a file.
 */
const XATTR = '/usr/bin/xattr';

/**
 * Which marks a file or an app bears, that of its download among them.
 */
const marksOf = (app: string) => {
  return Effect.map(ran(XATTR, ['-r', app]), Struct.get('stdout'));
};

layer(NodeServices.layer, {
  excludeTestServices: true,
})('Copying an app', (it) => {
  it.effect('keeps its seal and leaves out the mark of its download', ({ skip }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const appSeal = yield* AppSeal;
      const isMac = yield* fileSystem.exists(CODESIGN);

      if (!isMac) {
        return skip();
      }

      const { app } = yield* sealedApp;
      const folder = yield* temporaryDirectory();

      yield* ran(XATTR, ['-r', '-w', QUARANTINE, '0081;00000000;Safari;', app]);
      const copy = yield* Effect.provideService(copyApp(app, 'Editor.app'), LibraryFolder, folder);
      const before = yield* marksOf(app);
      const after = yield* marksOf(copy);
      const running = yield* appSeal.codeHashOf(app);
      const copied = yield* appSeal.codeHashOf(copy);

      yield* appSeal.check(copy);

      assert.include(before, QUARANTINE);
      assert.notInclude(after, QUARANTINE);
      assert.strictEqual(copy, path.join(folder, 'unpacking', 'Editor.app'));
      assert.strictEqual(copied, running);
    }).pipe(provideBuilt(AppSeal.layerNoDeps));
  });

  it.effect('fails where the app is not there', ({ skip }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const isMac = yield* fileSystem.exists(CODESIGN);

      if (!isMac) {
        return skip();
      }

      const folder = yield* temporaryDirectory();
      const copying = Effect.provideService(copyApp(path.join(folder, 'Gone.app'), 'Editor.app'), LibraryFolder, folder);
      const { _tag } = yield* Effect.flip(copying);

      assert.strictEqual(_tag, 'LibraryUnusable');
    });
  });
});
