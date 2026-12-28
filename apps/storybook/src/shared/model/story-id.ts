import { Schema } from 'effect';

/**
 * The name Storybook gives a story in its addresses.
 */
export const StoryIdSchema = Schema.String.pipe(Schema.brand('StoryId'));
