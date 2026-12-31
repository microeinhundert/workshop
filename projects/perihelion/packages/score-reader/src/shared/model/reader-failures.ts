import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * One thing a file is refused for.
 */
export const FileRefusal = Schema.Struct({
  /**
   * The ID of the Clip it is in, which stays the same as Clips before it come and go.
   */
  clip: Schema.optionalKey(Schema.String),
  message: Schema.String,

  /**
   * Where it stands in the file, `Lanes[0].Clips[2].StartBeat`, and empty for the file as a whole.
   */
  path: Schema.String,
});

/**
 * One thing a file is refused for.
 */
export type FileRefusal = typeof FileRefusal.Type;

/**
 * What a failure of the reader says.
 */
const failureFields = {
  cause: ServerOnlyCause,

  /**
   * How many things the file is refused for, of which `refusals` has the first.
   */
  count: Schema.Int,
  message: Schema.String,
  refusals: Schema.Array(FileRefusal),
};

/**
 * The text of a file is no music of a Track that the Stage could play: it is no JSON, or the document in it is refused.
 */
export class MusicUnreadable extends Schema.TaggedError<
  MusicUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('MusicUnreadable', failureFields) {}

/**
 * The text of a file is no Score that the Stage could play over the Track asked for: it is
 * no JSON, or the document in it is refused, for another Track too.
 */
export class ScoreUnreadable extends Schema.TaggedError<
  ScoreUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('ScoreUnreadable', failureFields) {}
