import { Option, pipe } from 'effect';
import { afterEach, expect } from 'vitest';
import { page } from 'vitest/browser';

import { hasPassed } from '#src/shared/lib/story-outcome.ts';
import { storyPicture } from '#src/shared/model/story-picture.ts';

/**
 * Compares the whole window of each story that has a picture with it, once the story has passed.
 */
afterEach(async ({ story, task }) => {
  const picture = pipe(
    storyPicture(task.meta, story?.tags ?? []),
    Option.filter(() => {
      return hasPassed(task);
    }),
  );

  if (Option.isSome(picture)) {
    // Soft, so that the same run goes on to the accessibility of the story and tells both.
    await expect.soft(page.elementLocator(document.body)).toMatchScreenshot(picture.value);
  }
});
