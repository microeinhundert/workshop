import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { firstOf, printedBy } from '@microeinhundert/test-kit';
import { ByteSize, Effect, FileSystem, Layer, Path } from 'effect';

import { Platform, VersionNumber } from '#src/features/version-list/model/version.ts';
import { AppManifest } from '#src/shared/api/app-manifest.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';
import { fileSha256 } from '#src/shared/api/file-digest.ts';
import { editorArguments, editorListIn, editorManifest, packedEditor, runSignEditor } from '#tests/helpers/app-signing-runs.ts';
import { COMMAND_PLATFORM, createdKey } from '#tests/helpers/command-platform.ts';
import { CODESIGN, ran, sealedApp } from '#tests/helpers/sealed-app.ts';
import { CODE_HASH } from '#tests/helpers/whole-seal.ts';

/**
 * Signs an archive of the real app of the editor on the Mac the test runs on, and gives the code hash that Mac tells.
 */
const signedOnMac = Effect.fnUntraced(
  function* (args: readonly string[], app: string) {
    const appSeal = yield* AppSeal;

    yield* runSignEditor(args);

    return yield* appSeal.codeHashOf(app);
  },
  provideBuilt(Layer.merge(AppSeal.layerNoDeps, AppManifest.layerNoDeps)),
);

// A test console per case, so each reads only what its own run printed.
layer(COMMAND_PLATFORM, {
  buildPerTest: true,
})('The signing command of an app of macOS', (it) => {
  it.effect('publishes the code hash of the app and the system it needs, beside what every Version says', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const key = yield* createdKey;
      const archive = yield* packedEditor;
      const { args, list } = yield* editorArguments(key.file, archive);
      const { logText } = yield* printedBy(Effect.provideService(runSignEditor(args), AppManifest, editorManifest()));
      const listed = yield* editorListIn(list, key.logText);
      const { size } = yield* fileSystem.stat(archive);
      const sha256 = yield* fileSha256(archive);

      assert.strictEqual(logText, `signed ${list} as number 1 with the key ${key.logText}`);
      deepStrictEqual(listed, {
        product: 'invalid.example.editor',
        sequence: 1,
        versions: [
          {
            archive: 'editor-1.4.0.tar.gz',
            cdhash: CODE_HASH,
            minimumSystem: '13.0',
            platform: Platform.make('darwin-arm64'),
            sha256,
            size: ByteSize.toNumberUnsafe(size),
            unpackedSize: 10,
            version: VersionNumber.make('1.4.0'),
          },
        ],
      });
    });
  });

  it.effect('signs a real app, with the code hash its Mac tells', ({ skip }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      if (!(yield* fileSystem.exists(CODESIGN))) {
        return skip();
      }

      const key = yield* createdKey;
      const { app, folder } = yield* sealedApp;
      const archive = path.join(folder, 'editor-1.4.0.tar.gz');

      yield* ran('/usr/bin/tar', ['--no-xattrs', '--no-mac-metadata', '-czf', archive, '-C', folder, 'Editor.app']);
      const { args, list } = yield* editorArguments(key.file, archive);
      const codeHash = yield* signedOnMac(args, app);
      const { versions } = yield* editorListIn(list, key.logText);
      const { cdhash } = yield* firstOf(versions);

      assert.strictEqual(cdhash, codeHash);
    });
  });
});
