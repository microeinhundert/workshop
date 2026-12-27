import { Array, flow, Option, pipe, Schema, String } from 'effect';

/**
 * What parts the id of a story from the name of a `.test()` of it.
 */
const TEST_SEPARATOR = ':';

/**
 * The tag of a story whose picture is kept.
 */
const PICTURE_TAG = 'picture';

/**
 * The id Storybook gives a story, or a `.test()` of one.
 */
const StoryIdSchema = Schema.String.pipe(Schema.brand('StoryId'));

/**
 * What is known of the story a test ran: the id Storybook notes on the test, which that of a `.test()` goes on from,
 * and the tags of the story, which names no `.test()` itself.
 */
const StoryTestSchema = Schema.Struct({
  storyId: StoryIdSchema,
  tags: Schema.Array(Schema.String),
});

/**
 * The name of the picture kept for the story a test ran: only one with the tag `picture` has any. A `.test()` of a
 * story has none, since it starts from the same picture.
 */
export const storyPicture = flow(
  Schema.decodeUnknownOption(StoryTestSchema),
  Option.filter(({ storyId, tags }) => {
    return Array.contains(tags, PICTURE_TAG) && !pipe(storyId, String.includes(TEST_SEPARATOR));
  }),
  Option.map(({ storyId }): string => {
    return storyId;
  }),
);
