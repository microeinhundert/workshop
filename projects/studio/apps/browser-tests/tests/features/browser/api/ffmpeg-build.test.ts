import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, ConfigProvider, Effect, FileSystem, Path, String } from 'effect';

import { ffmpegBrowsersFolder, synthesizedBrowsersPath } from '#src/features/browser/api/ffmpeg-build.ts';
import { fakePlaywright } from '#tests/helpers/fake-playwright.ts';
import { toolFailureMessage } from '#tests/helpers/tool-failure.ts';

/**
 * The build, with the synthesized browsers folder at `folder`.
 */
const inFolder = (folder: string) => {
  return ffmpegBrowsersFolder.pipe(
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromUnknown({
        BROWSER_TESTS_BROWSERS_FOLDER: folder,
      }),
    ),
  );
};

layer(NodeServices.layer)('Ffmpeg build', (it) => {
  it.effect('resolves a relative synthesized browsers folder to an absolute path', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const folder = yield* synthesizedBrowsersPath.pipe(
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromUnknown({
            BROWSER_TESTS_BROWSERS_FOLDER: 'relative/browsers',
          }),
        ),
      );

      assert.strictEqual(folder, path.resolve('relative/browsers'));
    });
  });

  it.effect('passes when the build the pinned Playwright records with is installed', () => {
    return Effect.gen(function* () {
      const playwright = yield* fakePlaywright('installed');

      yield* playwright.provide(ffmpegBrowsersFolder);
    });
  });

  it.effect('fails at once, naming the folder and the fix, when the build is missing', () => {
    return Effect.gen(function* () {
      const playwright = yield* fakePlaywright('missing');

      const message = yield* toolFailureMessage(playwright.provide(ffmpegBrowsersFolder));

      assert.include(message, `missing at ${playwright.location}`);
      assert.include(message, 'npx playwright install ffmpeg');
      assert.include(message, 'ships no other revision');
      assert.notInclude(message, 'ln -s');
    });
  });

  it.effect('fails with what Playwright printed when it names no install location', () => {
    return Effect.gen(function* () {
      const playwright = yield* fakePlaywright('unlocated');

      const message = yield* toolFailureMessage(playwright.provide(ffmpegBrowsersFolder));

      assert.include(message, 'playwright install --dry-run ffmpeg named no install location.');
      assert.include(message, 'nothing to install');
    });
  });

  it.effect('fails with the exit code and output of Playwright when it cannot say where the build belongs', () => {
    return Effect.gen(function* () {
      const playwright = yield* fakePlaywright('failing');

      const message = yield* toolFailureMessage(playwright.provide(ffmpegBrowsersFolder));

      assert.include(message, 'playwright install --dry-run ffmpeg failed with exit code 1.');
      assert.include(message, 'browsers are not installable here');
    });
  });

  it.effect('fails when the folder exists but holds no ffmpeg executable', () => {
    return Effect.gen(function* () {
      const playwright = yield* fakePlaywright('hollow');

      const message = yield* toolFailureMessage(playwright.provide(ffmpegBrowsersFolder));

      assert.include(message, `missing at ${playwright.location}: it holds none of ffmpeg-linux, ffmpeg-linux.exe`);
    });
  });

  it.effect('links the shipped build under the wanted name in a folder of its own, beside every other entry', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const playwright = yield* fakePlaywright('older');

      const folder = yield* playwright.provide(ffmpegBrowsersFolder);

      assert.notStrictEqual(folder, path.dirname(playwright.location));

      const aliased = yield* fileSystem.exists(path.join(folder, path.basename(playwright.location), 'ffmpeg-linux'));
      const chromium = yield* fileSystem.exists(path.join(folder, 'chromium-1243'));
      const handMade = yield* fileSystem.exists(playwright.location);

      assert.isTrue(aliased);
      assert.isTrue(chromium);
      assert.isFalse(handMade);
    });
  });

  it.effect('leaves a second run as it was, with the same links', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const playwright = yield* fakePlaywright('older');

      const folder = yield* playwright.provide(ffmpegBrowsersFolder);
      const before = yield* fileSystem.readLink(path.join(folder, 'ffmpeg-1013'));
      const again = yield* playwright.provide(ffmpegBrowsersFolder);
      const after = yield* fileSystem.readLink(path.join(again, 'ffmpeg-1013'));
      const entries = yield* fileSystem.readDirectory(folder);

      assert.strictEqual(again, folder);
      assert.strictEqual(after, before);
      assert.deepStrictEqual(Array.sort(entries, String.Order), ['chromium-1243', 'ffmpeg-1011', 'ffmpeg-1013']);
    });
  });

  it.effect('replaces a link that dangles or points elsewhere', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const playwright = yield* fakePlaywright('older');
      const elsewhere = yield* fileSystem.makeTempDirectoryScoped();

      yield* fileSystem.symlink(path.join(elsewhere, 'gone'), path.join(playwright.browsers, 'chromium-1243'));
      yield* fileSystem.symlink(elsewhere, path.join(playwright.browsers, 'ffmpeg-1013'));

      const folder = yield* playwright.provide(ffmpegBrowsersFolder);

      const chromium = yield* fileSystem.readLink(path.join(folder, 'chromium-1243'));
      const ffmpeg = yield* fileSystem.readLink(path.join(folder, 'ffmpeg-1013'));
      const leftovers = yield* fileSystem.readDirectory(folder);

      assert.strictEqual(chromium, path.join(path.dirname(playwright.location), 'chromium-1243'));
      assert.strictEqual(ffmpeg, path.join(path.dirname(playwright.location), 'ffmpeg-1011'));
      assert.lengthOf(leftovers, 3);
    });
  });

  it.effect('refuses an entry that is a real folder, naming it and leaving it as it was', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const playwright = yield* fakePlaywright('older');
      const inner = path.join(playwright.browsers, 'chromium-1243', 'inner');

      yield* fileSystem.makeDirectory(inner, {
        recursive: true,
      });

      const message = yield* toolFailureMessage(playwright.provide(ffmpegBrowsersFolder));
      const kept = yield* fileSystem.exists(inner);

      assert.include(message, path.join(playwright.browsers, 'chromium-1243'));
      assert.include(message, 'remove it by hand');
      assert.isTrue(kept);
    });
  });

  it.effect('refuses an entry that is a file, leaving it as it was', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const playwright = yield* fakePlaywright('older');
      const file = path.join(playwright.browsers, 'ffmpeg-1013');

      yield* fileSystem.writeFileString(file, 'mine');

      const message = yield* toolFailureMessage(playwright.provide(ffmpegBrowsersFolder));
      const content = yield* fileSystem.readFileString(file);

      assert.include(message, 'remove it by hand');
      assert.strictEqual(content, 'mine');
    });
  });

  it.effect('fails when the synthesized folder is the real one under another path, and keeps every real entry', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const playwright = yield* fakePlaywright('installed');
      const real = path.dirname(playwright.location);
      const alias = path.join(playwright.browsers, 'alias');

      yield* fileSystem.symlink(real, alias);

      const message = yield* toolFailureMessage(playwright.provide(inFolder(alias)));
      const entries = yield* fileSystem.readDirectory(real);
      const executable = yield* fileSystem.exists(path.join(playwright.location, 'ffmpeg-linux'));

      assert.include(message, 'is the real browsers folder itself');
      assert.deepStrictEqual(Array.sort(entries, String.Order), ['ffmpeg-1013']);
      assert.isTrue(executable);
    });
  });

  it.effect('fails when the synthesized folder lies inside the real one, and keeps every real entry', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const playwright = yield* fakePlaywright('installed');
      const real = path.dirname(playwright.location);

      const message = yield* toolFailureMessage(playwright.provide(inFolder(path.join(real, 'nested'))));
      const executable = yield* fileSystem.exists(path.join(playwright.location, 'ffmpeg-linux'));

      assert.include(message, 'is the real browsers folder itself');
      assert.isTrue(executable);
    });
  });

  it.effect('fails when the real folder lies inside the synthesized one', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const playwright = yield* fakePlaywright('installed');
      const real = path.dirname(playwright.location);

      const message = yield* toolFailureMessage(playwright.provide(inFolder(path.dirname(real))));

      assert.include(message, 'is the real browsers folder itself');
    });
  });

  it.effect('fails, naming the folder, when the real browsers folder is the synthesized one', () => {
    return Effect.gen(function* () {
      const playwright = yield* fakePlaywright('installed', 'real');

      const message = yield* toolFailureMessage(playwright.provide(ffmpegBrowsersFolder));

      assert.include(message, 'is the real browsers folder itself');
      assert.include(message, 'BROWSER_TESTS_BROWSERS_FOLDER');
    });
  });

  it.effect('links the newest shipped build under the wanted name when the wanted folder holds no executable', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const playwright = yield* fakePlaywright('hollow');
      const shipped = path.join(path.dirname(playwright.location), 'ffmpeg-1011');

      yield* fileSystem.makeDirectory(shipped);
      yield* fileSystem.writeFileString(path.join(shipped, 'ffmpeg-linux'), '');

      const folder = yield* playwright.provide(ffmpegBrowsersFolder);
      const aliased = yield* fileSystem.exists(path.join(folder, 'ffmpeg-1013', 'ffmpeg-linux'));

      assert.isTrue(aliased);
    });
  });

  it.effect('names the folder the failure of building it came from', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const playwright = yield* fakePlaywright('older');

      yield* fileSystem.writeFileString(path.join(playwright.browsers, 'blocked'), '');

      const blocked = ffmpegBrowsersFolder.pipe(
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromUnknown({
            BROWSER_TESTS_BROWSERS_FOLDER: path.join(playwright.browsers, 'blocked', 'inside'),
          }),
        ),
      );

      const message = yield* toolFailureMessage(playwright.provide(blocked));

      assert.include(message, 'Could not build the browsers folder');
    });
  });
});
