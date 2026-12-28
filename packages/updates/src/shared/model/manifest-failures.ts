import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * What an app of macOS says of itself could not be read. The message says why, without the path of the app.
 */
export class ManifestUnread extends Schema.TaggedError<
  ManifestUnread,
  {
    readonly brand: unique symbol;
  }
>()('ManifestUnread', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {}
