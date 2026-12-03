import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Option, Path } from 'effect';

import { installedChromium } from '#src/features/browsers/lib/installed-chromium.ts';
import { temporaryDirectory } from '#src/shared/lib/temporary-files.ts';

/**
 * Where a build of Chromium keeps its executable, below its folder in the browsers folder.
 */
const EXECUTABLE = 'chrome-linux64/chrome';

/**
 * Where a build of Chromium's headless shell keeps its executable, below its folder in the browsers folder.
 */
const SHELL_EXECUTABLE = 'chrome-headless-shell-linux64/chrome-headless-shell';

layer(NodeServices.layer)('installedChromium', (it) => {
  it.effect('launches the build Playwright wants where it is installed', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const browsers = yield* temporaryDirectory({
        [`chromium-1243/${EXECUTABLE}`]: 'older',
        [`chromium-1255/${EXECUTABLE}`]: 'wanted',
      });

      const wanted = path.join(browsers, 'chromium-1255', EXECUTABLE);

      const launched = yield* installedChromium(wanted);

      assert.deepStrictEqual(launched, Option.some(wanted));
    });
  });

  it.effect('leaves the launch to Playwright, which starts the headless shell, where only that shell of the wanted build is installed', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const browsers = yield* temporaryDirectory({
        [`chromium-1243/${EXECUTABLE}`]: 'older',
        [`chromium_headless_shell-1255/${SHELL_EXECUTABLE}`]: 'the shell CI installs',
      });

      const launched = yield* installedChromium(path.join(browsers, 'chromium-1255', EXECUTABLE));

      assert.deepStrictEqual(launched, Option.none());
    });
  });

  it.effect('falls back to the newest build of the same browser installed beside it when the wanted one is missing', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const browsers = yield* temporaryDirectory({
        [`chromium-998/${EXECUTABLE}`]: 'oldest',
        [`chromium-1243/${EXECUTABLE}`]: 'newest installed',
        [`chromium_headless_shell-1250/${EXECUTABLE}`]: 'another browser',
        'chromium-1250/INSTALLATION_COMPLETE': 'no executable',
      });

      const launched = yield* installedChromium(path.join(browsers, 'chromium-1255', EXECUTABLE));

      assert.deepStrictEqual(launched, Option.some(path.join(browsers, 'chromium-1243', EXECUTABLE)));
    });
  });

  it.effect('leaves the launch to Playwright, which names what is missing, when no build of the browser is installed', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const browsers = yield* temporaryDirectory();

      const launched = yield* installedChromium(path.join(browsers, 'chromium-1255', EXECUTABLE));
      const launchedElsewhere = yield* installedChromium(path.join(browsers, 'missing', 'chromium-1255', EXECUTABLE));

      assert.deepStrictEqual(launched, Option.none());
      assert.deepStrictEqual(launchedElsewhere, Option.none());
    });
  });
});
