import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * A packaged Launcher could not be packed into an archive that people can download. The message says why.
 */
export class PackingRefused extends Schema.TaggedError<
  PackingRefused,
  {
    readonly brand: unique symbol;
  }
>()('PackingRefused', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {}
