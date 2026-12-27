import { Schema } from 'effect';

/**
 * The repository root's `package.json`, reduced to the workspace globs it declares (`apps/*`, `projects/*\/apps/*`):
 * the one place the list of workspaces is written. npm and Yarn write them as an array, Yarn also as `{ packages }`.
 */
export const RootManifestSchema = Schema.Struct({
  workspaces: Schema.Union([
    Schema.Array(Schema.String),
    Schema.Struct({
      packages: Schema.Array(Schema.String),
    }),
  ]),
});

/**
 * Whether a root manifest writes its workspace globs as an array.
 */
const isGlobList = Schema.is(Schema.Array(Schema.String));

/**
 * The workspace globs a root manifest declares, in either form.
 */
export const globsOf = ({ workspaces }: typeof RootManifestSchema.Type): readonly string[] => {
  if (isGlobList(workspaces)) {
    return workspaces;
  }

  return workspaces.packages;
};
