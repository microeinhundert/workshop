import { flow, Option, Predicate, Schema, String } from 'effect';

/**
 * What parts the id of a story from the name of a `.test()` of it.
 */
const TEST_SEPARATOR = ':';

/**
 * The id Storybook gives a story, or a `.test()` of one.
 */
const StoryIdSchema = Schema.String.pipe(Schema.brand('StoryId'));

/**
 * What Storybook notes on the Vitest test of a story.
 */
const StoryTestSchema = Schema.Struct({
  storyId: StoryIdSchema,
});

/**
 * The name of the picture kept for the story a test ran, given what is noted on the test. A `.test()` of a story has
 * none, since it starts from the same picture.
 */
export const storyPicture = flow(
  Schema.decodeUnknownOption(StoryTestSchema),
  Option.map(({ storyId }): string => {
    return storyId;
  }),
  Option.filter(Predicate.not(String.includes(TEST_SEPARATOR))),
);
