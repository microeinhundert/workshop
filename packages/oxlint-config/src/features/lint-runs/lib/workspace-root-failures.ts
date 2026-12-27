import { Schema } from 'effect';

/**
 * No folder from the one a lookup started in up to the file system's root holds the `package.json` it looked for (one
 * that declares `workspaces`, or any): the lookup did not start inside the repository or a package.
 */
export class ManifestFolderMissing extends Schema.TaggedError<
  ManifestFolderMissing,
  {
    readonly brand: unique symbol;
  }
>()('ManifestFolderMissing', {
  from: Schema.String,
  message: Schema.String,
}) {}
