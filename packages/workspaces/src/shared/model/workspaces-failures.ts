import { Schema } from 'effect';

/**
 * No folder from the one a lookup started in up to the top of its git checkout, or outside one up to the file system's
 * root, holds the `package.json` it looked for (one that declares `workspaces`, or any): the lookup did not start
 * inside the repository or a package, or the repository's own manifest is no JSON.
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

/**
 * A marker that is not a name of lower-case words joined by hyphens, so no line could start with it as a marker.
 */
export class MarkerNameInvalid extends Schema.TaggedError<
  MarkerNameInvalid,
  {
    readonly brand: unique symbol;
  }
>()('MarkerNameInvalid', {
  marker: Schema.String,
  message: Schema.String,
}) {}
