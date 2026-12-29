import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A signing key could not be read, or a Version could not be signed. The message says why.
 */
class SigningRefused extends Schema.TaggedError<
  SigningRefused,
  {
    readonly brand: unique symbol;
  }
>()('SigningRefused', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {
  /**
   * What a person reads when a command refuses: the message, which says what to do.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The refusal that says in words why nothing was signed.
 */
export const refused = (message: string) => {
  return (cause: unknown) => {
    return SigningRefused.make({
      cause,
      message,
    });
  };
};

/**
 * The refusal of a file to write whose folder is not there.
 */
export const refusedFolder = (folder: string) => {
  return refused(`${folder} does not exist. Make the folder first, or name a file in one that does`);
};

/**
 * The refusal of an archive whose Version, as a person tells of it, is none of its product. It names what is wrong.
 */
export const refusedVersion = (archive: string) => {
  return (error: Schema.SchemaError) => {
    return refused(`${archive} cannot be signed with what the command was told of it: ${error.message}`)(error);
  };
};
