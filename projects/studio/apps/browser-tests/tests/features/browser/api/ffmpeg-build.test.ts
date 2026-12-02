import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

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
      assert.include(message, `ln -s <the installed ffmpeg-<revision> folder> ${playwright.location}`);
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
});
