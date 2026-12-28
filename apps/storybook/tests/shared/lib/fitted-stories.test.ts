import { assert, layer } from '@effect/vitest';
import { BROWSER_CASE_TIMEOUT } from '@microeinhundert/test-kit/browsers';
import { Duration, Effect } from 'effect';

import { fixtureStorybookLayer } from '#tests/helpers/fixture-storybook.ts';
import { storyBoxOf } from '#tests/helpers/shown-frame.ts';
import { opened, previewOf } from '#tests/helpers/shown-storybook.ts';

/**
 * Longer than a story takes to be fitted once it is drawn.
 */
const SETTLED = Duration.millis(300);

// The live clock, so that the limits of the server and of the page waits run out.
layer(fixtureStorybookLayer, {
  excludeTestServices: true,
  timeout: BROWSER_CASE_TIMEOUT,
})('fitStories', (it) => {
  it.effect(
    'shows a story on a docs page as high as what it fills, in a window that is not lower for it',
    () => {
      return Effect.gen(function* () {
        const { page } = yield* opened('?path=/docs/plain-note--docs');
        const preview = yield* previewOf(page);
        const fitted = yield* storyBoxOf(preview, 'plain-note--main', 64);

        yield* Effect.promise(() => {
          return preview.locator('#iframe--plain-note--windowed').scrollIntoViewIfNeeded();
        });
        // It is as high from the start, so it is looked at again once a wrong fit would have made it lower.
        yield* storyBoxOf(preview, 'plain-note--windowed', 480);
        yield* Effect.sleep(SETTLED);
        const windowed = yield* storyBoxOf(preview, 'plain-note--windowed', 480);

        assert.deepStrictEqual(fitted, {
          box: 64,
          window: 600,
        });
        assert.deepStrictEqual(windowed, {
          box: 480,
          window: 480,
        });
      });
    },
    BROWSER_CASE_TIMEOUT,
  );
});
