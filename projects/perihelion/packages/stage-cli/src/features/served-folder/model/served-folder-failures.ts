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
