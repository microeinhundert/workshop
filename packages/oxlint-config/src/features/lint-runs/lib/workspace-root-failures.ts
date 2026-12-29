import { Schema } from 'effect';

/**
 * No folder from the one a lookup started in up to the top of its git checkout, or outside
 * one up to the file system's root, holds a `package.json` that declares `workspaces`: the
 * lookup did not start inside the repository, or the repository's own manifest is no JSON.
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
