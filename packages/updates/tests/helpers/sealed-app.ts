import { PROCESS_GRACE, runProcess, unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The program that seals an app and checks its seal, which only macOS has: a test of a real app is skipped without it.
 */
export const CODESIGN = '/usr/bin/codesign';

/**
 * What the app says of itself, without which it cannot be sealed.
 */
const APP_MANIFEST = unindent`
  <?xml version="1.0" encoding="UTF-8"?>
  <plist version="1.0"><dict>
  <key>CFBundleExecutable</key><string>Editor</string>
  <key>CFBundleIdentifier</key><string>invalid.example.editor</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.4.0</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  </dict></plist>
`;

/**
 * Runs a program to its end.
 */
export const ran = (program: string, args: readonly string[]) => {
  return runProcess(
    ChildProcess.make(program, args, {
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
};

/**
 * Seals an app as its maker does, without a certificate.
 */
export const sealed = (app: string) => {
  return ran(CODESIGN, ['--force', '--sign', '-', app]);
};

/**
 * A folder that holds the sealed app of the editor, and the path of the app in it. Only a Mac can make one.
 */
export const sealedApp = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const folder = yield* temporaryDirectory({
    'Editor.app/Contents/Info.plist': APP_MANIFEST,
    'Editor.app/Contents/Resources/en/text': 'editor\n',
  });

  const app = path.join(folder, 'Editor.app');
  const programs = path.join(app, 'Contents', 'MacOS');

  yield* fileSystem.makeDirectory(programs);
  yield* fileSystem.copyFile('/usr/bin/true', path.join(programs, 'Editor'));
  yield* sealed(app);

  return {
    app,
    folder,
  };
});
