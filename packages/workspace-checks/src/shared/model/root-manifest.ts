import { Schema } from 'effect';

/**
 * The repository root's `package.json`, reduced to the workspace globs it declares (`apps/*`, `projects/*\/apps/*`):
 * the one place the list of workspaces is written.
 */
export const RootManifestSchema = Schema.Struct({
  workspaces: Schema.Array(Schema.String),
});
