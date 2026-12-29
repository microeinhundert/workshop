import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * An app of macOS says nothing readable of itself: its `Info.plist` is missing, or is not what one holds. The message
 * says what is wrong with it, without the path of the app.
 */
export class ManifestBroken extends Schema.TaggedError<
  ManifestBroken,
  {
    readonly brand: unique symbol;
  }
>()('ManifestBroken', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {}

/**
 * The program that reads what an app says of itself could not be run to its end. That says nothing about the app: only
 * a Mac has the program.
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
