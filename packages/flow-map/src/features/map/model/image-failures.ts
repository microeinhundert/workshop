import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Array, Schema } from 'effect';

/**
 * The typeface has no letter for something a map says, so an image would show a hole there.
 */
export class LettersMissing extends Schema.TaggedError<
  LettersMissing,
  {
    readonly brand: unique symbol;
  }
>()('LettersMissing', {
  letters: Schema.Array(Schema.String),
}) {
  /**
   * What is missing, and what helps.
   */
  override get message(): string {
    return `The typeface of the map has no letter for ${Array.join(this.letters, ' ')}: leave it out of the description`;
  }
}

/**
 * An image of a map could not be turned into a PNG.
 */
export class PngNotMade extends Schema.TaggedError<
  PngNotMade,
  {
    readonly brand: unique symbol;
  }
>()('PngNotMade', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {}
