import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * A signing key could not be read, or a release could not be signed. The message says why.
 */
export class SigningRefused extends Schema.TaggedError<
  SigningRefused,
  {
    readonly brand: unique symbol;
  }
>()('SigningRefused', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {}
