import { ServerOnlyCause, thrownText } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A name on the command line that no picture of the docs has.
 */
export class PictureUnknown extends Schema.TaggedError<
  PictureUnknown,
  {
    readonly brand: unique symbol;
  }
>()('PictureUnknown', {
  message: Schema.String,
}) {
  /**
   * What a person reads: the message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A picture that could not be read, converted or written.
 */
export class PictureUnconverted extends Schema.TaggedError<
  PictureUnconverted,
  {
    readonly brand: unique symbol;
  }
>()('PictureUnconverted', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {
  /**
   * What a person reads: the message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A file the pictures are taken by that does not hold what it should.
 */
export class RecipeFileUnreadable extends Schema.TaggedError<
  RecipeFileUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('RecipeFileUnreadable', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {
  /**
   * What a person reads: the message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The failure of a file of the given name, from what reading it failed with.
 */
export const unreadable = (file: string) => {
  return (cause: unknown) => {
    return RecipeFileUnreadable.make({
      cause,
      message: `${file} could not be read: ${thrownText(cause)}`,
    });
  };
};
