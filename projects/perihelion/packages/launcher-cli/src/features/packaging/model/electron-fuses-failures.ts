import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * A fuse of the app could not be set, so no app is made. The message says why.
 */
export class FusesRefused extends Schema.TaggedError<
  FusesRefused,
  {
    readonly brand: unique symbol;
  }
>()('FusesRefused', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {}
