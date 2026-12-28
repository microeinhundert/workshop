import { Schema } from 'effect';

/**
 * A page shows a story that no workspace has: it was renamed or removed, or its id is misspelt.
 */
export class StoryNotFound extends Schema.TaggedError<
  StoryNotFound,
  {
    readonly brand: unique symbol;
  }
>()('StoryNotFound', {
  message: Schema.String,
}) {}
