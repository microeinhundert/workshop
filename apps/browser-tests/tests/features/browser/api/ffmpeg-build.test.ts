import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { requireFfmpegBuild } from '#src/features/browser/api/ffmpeg-build.ts';
import { fakePlaywright } from '#tests/helpers/fake-playwright.ts';
import { toolFailureMessage } from '#tests/helpers/tool-failure.ts';

layer(NodeServices.layer)('Ffmpeg build', (it) => {
  it.effect('passes when the build the pinned Playwright records with is installed', () => {
    return Effect.gen(function* () {
      const playwright = yield* fakePlaywright(true);

      yield* playwright.provide(requireFfmpegBuild);
    });
  });

  it.effect('fails at once, naming the folder and the fix, when the build is missing', () => {
    return Effect.gen(function* () {
      const playwright = yield* fakePlaywright(false);

      const message = yield* toolFailureMessage(playwright.provide(requireFfmpegBuild));

      assert.include(message, `missing at ${playwright.location}`);
      assert.include(message, 'npx playwright install ffmpeg');
      assert.include(message, `ln -s <the installed ffmpeg-<revision> folder> ${playwright.location}`);
    });
  });
});
