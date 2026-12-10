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

/**
 * A workspace glob that would read outside the repository root: an absolute one, or one with a `..` segment, which
 * `FileSystem.glob` does not accept as a pattern and dies on.
 */
export class WorkspaceGlobInvalid extends Schema.TaggedError<
  WorkspaceGlobInvalid,
  {
    readonly brand: unique symbol;
  }
>()('WorkspaceGlobInvalid', {
  glob: Schema.String,
  message: Schema.String,
}) {}
