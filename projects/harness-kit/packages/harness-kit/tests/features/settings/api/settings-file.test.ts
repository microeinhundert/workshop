import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, FileSystem, Path, pipe, PlatformError, String } from 'effect';
import { TestClock } from 'effect/testing';

import { readSettings, writeSettings } from '#src/features/settings/api/settings-file.ts';

/**
 * A settings file that holds one setting and no hooks.
 */
const SETTINGS_TEXT = '{\n  "permissions": {\n    "allow": ["Bash(git status)"]\n  }\n}\n';

/**
 * A temporary project whose settings file holds {@link SETTINGS_TEXT}; the file's path.
 */
const settingsFile = Effect.gen(function* () {
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    '.claude/settings.json': SETTINGS_TEXT,
  });

  return path.join(root, '.claude', 'settings.json');
});

/**
 * A file system whose every text write stores the first characters of the text and then fails, as a write killed half
 * way does.
 */
const cutShort = (fileSystem: FileSystem.FileSystem): FileSystem.FileSystem => {
  return FileSystem.FileSystem.of({
    ...fileSystem,
    writeFileString: (file, data, options) => {
      return Effect.andThen(
        fileSystem.writeFileString(file, pipe(data, String.slice(0, 5)), options),
        Effect.fail(
          PlatformError.systemError({
            _tag: 'Unknown',
            method: 'writeFileString',
            module: 'FileSystem',
          }),
        ),
      );
    },
  });
};

layer(NodeServices.layer)('Settings file', (it) => {
  it.effect('keeps the file as it was when a write of it fails half way', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const file = yield* settingsFile;
      const read = yield* readSettings(file);

      const failure = yield* writeSettings(file, read.settings, read).pipe(Effect.provideService(FileSystem.FileSystem, cutShort(fileSystem)), Effect.flip);
      const text = yield* fileSystem.readFileString(file);

      assert.strictEqual(failure._tag, 'SettingsUnreadable');
      assert.strictEqual(text, SETTINGS_TEXT);
    });
  });

  it.effect('refuses to write over a file that changed since it was read, advising to run the sync again', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const file = yield* settingsFile;
      const read = yield* readSettings(file);
      const changed = '{\n  "permissions": {\n    "allow": ["Bash(git status)", "Bash(ls)"]\n  }\n}\n';

      yield* fileSystem.writeFileString(file, changed);
      const failure = yield* Effect.flip(writeSettings(file, read.settings, read));
      const text = yield* fileSystem.readFileString(file);

      assert.strictEqual(failure._tag, 'SettingsChangedMeanwhile');
      assert.include(failure.message, 'changed while harness-kit synced it');
      assert.include(failure.message, 'harness-kit settings sync');
      assert.notInclude(failure.message, 'by hand');
      assert.strictEqual(text, changed);
    });
  });

  it.effect('writes through a settings file that is a symbolic link, which stays a link to the file that holds the new text', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const real = yield* settingsFile;
      const root = yield* temporaryDirectory();
      const linked = path.join(root, 'settings.json');
      yield* fileSystem.symlink(real, linked);

      const read = yield* readSettings(linked);

      yield* writeSettings(
        linked,
        {
          ...read.settings,
          hooks: {},
        },
        read,
      );

      const target = yield* fileSystem.readLink(linked);
      const written = yield* fileSystem.readFileString(real);
      const beside = yield* fileSystem.readDirectory(root);

      assert.strictEqual(target, real);
      assert.include(written, '"hooks": {}');
      assert.deepStrictEqual(beside, ['settings.json']);
    });
  });

  it.effect("writes through a settings file that is a symbolic link to a file that does not exist yet, relative to the link's folder, and keeps the link", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const linked = path.join(root, '.claude', 'settings.json');
      yield* fileSystem.makeDirectory(path.dirname(linked));
      yield* fileSystem.symlink('../dotfiles/claude-settings.json', linked);

      const read = yield* readSettings(linked);

      yield* writeSettings(linked, read.settings, read);

      const target = yield* fileSystem.readLink(linked);
      const written = yield* fileSystem.readFileString(path.join(root, 'dotfiles', 'claude-settings.json'));
      const beside = yield* fileSystem.readDirectory(path.dirname(linked));

      assert.strictEqual(target, '../dotfiles/claude-settings.json');
      assert.strictEqual(written, '{}\n');
      assert.deepStrictEqual(beside, ['settings.json']);
    });
  });

  it.effect('writes through a chain of two dangling symbolic links to the file the last one names', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const linked = path.join(root, 'settings.json');
      const middle = path.join(root, 'middle.json');
      const final = path.join(root, 'dotfiles', 'final.json');
      yield* fileSystem.symlink('middle.json', linked);
      yield* fileSystem.symlink('dotfiles/final.json', middle);

      const read = yield* readSettings(linked);

      yield* writeSettings(linked, read.settings, read);

      const written = yield* fileSystem.readFileString(final);
      const first = yield* fileSystem.readLink(linked);
      const second = yield* fileSystem.readLink(middle);

      assert.strictEqual(written, '{}\n');
      assert.strictEqual(first, 'middle.json');
      assert.strictEqual(second, 'dotfiles/final.json');
    });
  });

  it.effect('fails, naming the file and without hanging, on symbolic links that name each other', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const linked = path.join(root, 'settings.json');
      const other = path.join(root, 'other.json');
      const none = yield* readSettings(path.join(root, 'absent.json'));
      yield* fileSystem.symlink('other.json', linked);
      yield* fileSystem.symlink('settings.json', other);

      const looping: FileSystem.FileSystem = {
        ...fileSystem,
        readFileString: (file) => {
          return Effect.fail(
            PlatformError.systemError({
              _tag: 'NotFound',
              method: 'readFileString',
              module: 'FileSystem',
              pathOrDescriptor: file,
            }),
          );
        },
      };

      // Live clock: a broken resolution loops on real file system calls, which the test clock cannot interrupt,
      // so only a real deadline ends it with a failure.
      const failure = yield* writeSettings(linked, none.settings, none).pipe(Effect.provideService(FileSystem.FileSystem, looping), Effect.timeout(Duration.seconds(5)), TestClock.withLive, Effect.flip);

      assert.strictEqual(failure._tag, 'SettingsUnreadable');
      assert.include(failure.message, linked);
    });
  });

  it.effect('writes a file that does not exist yet, with its folder, and keeps the mode of one that does', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const fresh = path.join(root, '.claude', 'settings.json');
      const kept = yield* settingsFile;
      yield* fileSystem.chmod(kept, 0o600);

      const none = yield* readSettings(fresh);
      yield* writeSettings(fresh, none.settings, none);
      const held = yield* readSettings(kept);
      yield* writeSettings(kept, held.settings, held);

      const written = yield* fileSystem.readFileString(fresh);
      const info = yield* fileSystem.stat(kept);

      assert.strictEqual(written, '{}\n');
      assert.strictEqual(info.mode % 0o1000, 0o600);
    });
  });
});
