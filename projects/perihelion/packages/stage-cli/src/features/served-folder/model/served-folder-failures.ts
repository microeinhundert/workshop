import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A folder that was to be served holds no Track and no Score.
 */
export class ServedFolderEmpty extends Schema.TaggedError<
  ServedFolderEmpty,
  {
    readonly brand: unique symbol;
  }
>()('ServedFolderEmpty', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which says where the files have to lie.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A run asks for a Score in a way it cannot give: by half of what names it, or
 * by a second only a Score has; or its folder lacks what the Score needs, or has two of it.
 */
export class ScoreUnplaced extends Schema.TaggedError<
  ScoreUnplaced,
  {
    readonly brand: unique symbol;
  }
>()('ScoreUnplaced', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the flag or the file it is about.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A folder could not be served: it cannot be read, or no port of this machine could be opened.
 */
export class FolderNotServed extends Schema.TaggedError<
  FolderNotServed,
  {
    readonly brand: unique symbol;
  }
>()('FolderNotServed', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the folder and why.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
