import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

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
}) {}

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
