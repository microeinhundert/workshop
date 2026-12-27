import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { Archiver } from '#src/shared/api/archiver.ts';
import { ran, succeeds, unpacked } from '#tests/helpers/real-archives.ts';

/**
 * The manifest of a signed bundle: the program it runs and its identifier.
 */
const BUNDLE_MANIFEST = unindent`
  <?xml version="1.0" encoding="UTF-8"?>
  <plist version="1.0"><dict>
  <key>CFBundleExecutable</key><string>widgets</string>
  <key>CFBundleIdentifier</key><string>com.acme.widgets</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  </dict></plist>
`;

layer(NodeServices.layer)('Archiver and signatures', (it) => {
  it.effect('keeps the signature of a bundle that holds a signed script, its links, modes and attributes', ({ skip }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const signs = yield* fileSystem.exists('/usr/bin/codesign');

      // Only macOS signs folders and keeps a script's signature in extended attributes.
      if (!signs) {
        return skip();
      }

      const root = yield* temporaryDirectory({
        'Widgets.app/Contents/Info.plist': BUNDLE_MANIFEST,
        'Widgets.app/Contents/MacOS/helper': '#!/bin/sh\nexit 0\n',
        'Widgets.app/Contents/Resources/en/text': 'widgets\n',
      });

      const bundle = path.join(root, 'Widgets.app');

      yield* fileSystem.copyFile('/usr/bin/true', path.join(bundle, 'Contents/MacOS/widgets'));
      yield* fileSystem.chmod(path.join(bundle, 'Contents/MacOS/helper'), 0o755);
      yield* fileSystem.symlink('en', path.join(bundle, 'Contents/Resources/current'));
      yield* succeeds('/usr/bin/codesign', '--force', '--deep', '--sign', '-', bundle);
      yield* succeeds('/usr/bin/xattr', '-w', 'com.acme.note', 'kept', path.join(bundle, 'Contents/MacOS/helper'));

      const archiver = yield* Archiver.make;
      const file = path.join(root, 'widgets.tar.gz');

      yield* archiver.pack(
        [
          {
            folder: root,
            name: 'Widgets.app',
          },
        ],
        file,
      );

      const folder = yield* unpacked(file);
      const copy = path.join(folder, 'Widgets.app');
      const helper = path.join(copy, 'Contents/MacOS/helper');
      const verified = yield* ran('/usr/bin/codesign', '--verify', '--deep', '--strict', copy);
      const attributes = yield* succeeds('/usr/bin/xattr', helper);
      const note = yield* succeeds('/usr/bin/xattr', '-p', 'com.acme.note', helper);
      const { mode } = yield* fileSystem.stat(helper);
      const link = yield* fileSystem.readLink(path.join(copy, 'Contents/Resources/current'));

      assert.deepStrictEqual(verified, {
        code: ChildProcessSpawner.ExitCode(0),
        printed: '',
      });
      assert.include(attributes, 'com.apple.cs.CodeSignature');
      assert.strictEqual(note, 'kept');
      assert.strictEqual(mode & 0o777, 0o755);
      assert.strictEqual(link, 'en');
    });
  });
});
