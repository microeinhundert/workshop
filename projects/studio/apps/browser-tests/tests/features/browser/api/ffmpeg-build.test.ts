import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

import { requireFfmpegBuild } from '#src/features/browser/api/ffmpeg-build.ts';
import { fakePlaywright } from '#tests/helpers/fake-playwright.ts';
import { toolFailureMessage } from '#tests/helpers/tool-failure.ts';

layer(NodeServices.layer)('Ffmpeg build', (it) => {
  it.effect('passes when the build the pinned Playwright records with is installed', () => {
    return Effect.gen(function* () {
      const playwright = yield* fakePlaywright('installed');

      yield* playwright.provide(requireFfmpegBuild);
    });
  });

  it.effect('fails at once, naming the folder and the fix, when the build is missing', () => {
    return Effect.gen(function* () {
      const playwright = yield* fakePlaywright('missing');

      const message = yield* toolFailureMessage(playwright.provide(requireFfmpegBuild));

      assert.include(message, `missing at ${playwright.location}`);
      assert.include(message, 'npx playwright install ffmpeg');
      assert.include(message, 'ships none');
      assert.notInclude(message, 'ln -s');
    });
  });

  it.effect('fails with what Playwright printed when it names no install location', () => {
    return Effect.gen(function* () {
      const playwright = yield* fakePlaywright('unlocated');

      const message = yield* toolFailureMessage(playwright.provide(requireFfmpegBuild));

      assert.include(message, 'playwright install --dry-run ffmpeg named no install location.');
      assert.include(message, 'nothing to install');
    });
  });

  it.effect('fails with the exit code and output of Playwright when it cannot say where the build belongs', () => {
    return Effect.gen(function* () {
      const playwright = yield* fakePlaywright('failing');

      const message = yield* toolFailureMessage(playwright.provide(requireFfmpegBuild));

      assert.include(message, 'playwright install --dry-run ffmpeg failed with exit code 1.');
      assert.include(message, 'browsers are not installable here');
    });
  });

  it.effect('fails when the folder exists but holds no ffmpeg executable', () => {
    return Effect.gen(function* () {
      const playwright = yield* fakePlaywright('hollow');

      const message = yield* toolFailureMessage(playwright.provide(requireFfmpegBuild));

      assert.include(message, `missing at ${playwright.location}: it holds none of ffmpeg-linux, ffmpeg-linux.exe`);
    });
  });

  it.effect('links the shipped build under the wanted name in a folder of its own, beside every other entry', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const playwright = yield* fakePlaywright('older');

      const folder = yield* playwright.provide(requireFfmpegBuild);

      assert.notStrictEqual(folder, path.dirname(playwright.location));

      const aliased = yield* fileSystem.exists(path.join(folder, path.basename(playwright.location), 'ffmpeg-linux'));
      const chromium = yield* fileSystem.exists(path.join(folder, 'chromium-1243'));
      const handMade = yield* fileSystem.exists(playwright.location);

      assert.isTrue(aliased);
      assert.isTrue(chromium);
      assert.isFalse(handMade);
    });
  });
});
