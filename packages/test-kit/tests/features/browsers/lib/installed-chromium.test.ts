import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Path } from 'effect';

import { installedChromium } from '#src/features/browsers/lib/installed-chromium.ts';
import { temporaryDirectory } from '#src/shared/lib/temporary-files.ts';

/**
 * Where a build of Chromium keeps its executable, below its folder in the browsers folder.
 */
const EXECUTABLE = 'chrome-linux64/chrome';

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

      assert.strictEqual(launched, wanted);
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

      assert.strictEqual(launched, path.join(browsers, 'chromium-1243', EXECUTABLE));
    });
  });

  it.effect('keeps the wanted build, for Playwright to name, when no build of the browser is installed', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const browsers = yield* temporaryDirectory();
      const wanted = path.join(browsers, 'chromium-1255', EXECUTABLE);

      const elsewhere = path.join(browsers, 'missing', 'chromium-1255', EXECUTABLE);

      const launched = yield* installedChromium(wanted);
      const launchedElsewhere = yield* installedChromium(elsewhere);

      assert.strictEqual(launched, wanted);
      assert.strictEqual(launchedElsewhere, elsewhere);
    });
  });
});
