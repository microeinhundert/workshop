import { Option, pipe, Predicate } from 'effect';
import { afterEach, expect } from 'vitest';
import { page } from 'vitest/browser';

import { storyPicture } from '#src/shared/model/story-picture.ts';

/**
 * Compares the whole window of each story that has a picture with it, once the story has passed.
 */
afterEach(async ({ story, task }) => {
  // Storybook hands the story over before it notes the id. An id alone means that a new version hands it over
  // elsewhere, and then no picture would be compared.
  if (Predicate.hasProperty(task.meta, 'storyId')) {
    expect(story, 'the story Storybook hands to its test').toBeDefined();
  }

  const picture = pipe(
    storyPicture(task.meta, story?.tags ?? []),
    Option.filter(() => {
      return task.result?.state !== 'fail';
    }),
  );

  if (Option.isSome(picture)) {
    await expect(page.elementLocator(document.body)).toMatchScreenshot(picture.value);
  }
});
