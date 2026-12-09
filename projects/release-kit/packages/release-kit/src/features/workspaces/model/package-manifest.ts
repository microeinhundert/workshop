import { Predicate, Schema } from 'effect';

/**
 * A manifest's `repository`: a URL or shorthand, or an object whose `url` is one.
 */
const RepositoryFieldSchema = Schema.Union([
  Schema.String,
  Schema.Struct({
    url: Schema.String.pipe(Schema.optionalKey),
  }),
]);

/**
 * A manifest's `repository`.
 */
export type RepositoryField = typeof RepositoryFieldSchema.Type;

/**
 * A manifest's map of dependencies, package name to range.
 */
const DependenciesSchema = Schema.Record(Schema.String, Schema.String);

/**
 * A workspace's `package.json`, reduced to what release-kit infers from it: its name, version and repository, the
 * dependencies its artifact ships with (`dependencies` and `peerDependencies`, never `devDependencies`), and the
 * workspace globs of a repository root (an array, or Yarn's `{ packages }`). Every other key is ignored.
 */
export const PackageManifestSchema = Schema.Struct({
  dependencies: DependenciesSchema.pipe(Schema.optionalKey),
  name: Schema.String.pipe(Schema.optionalKey),
  peerDependencies: DependenciesSchema.pipe(Schema.optionalKey),
  repository: RepositoryFieldSchema.pipe(Schema.optionalKey),
  version: Schema.String.pipe(Schema.optionalKey),
  workspaces: Schema.Union([
    Schema.Array(Schema.String),
    Schema.Struct({
      packages: Schema.Array(Schema.String),
    }),
  ]).pipe(Schema.optionalKey),
});

/**
 * A workspace's manifest.
 */
export type PackageManifest = typeof PackageManifestSchema.Type;

/**
 * A workspace of the repository: its package name, its folder relative to the repository root (`.` for the root itself)
 * and its manifest.
 */
export interface Workspace {
  readonly folder: string;
  readonly manifest: PackageManifest;
  readonly name: string;
}

/**
 * The workspace globs a root manifest declares, none for a manifest that declares no workspaces.
 */
export const workspaceGlobs = (manifest: PackageManifest): readonly string[] => {
  const { workspaces } = manifest;

  if (Predicate.isUndefined(workspaces)) {
    return [];
  }

  if (Predicate.hasProperty(workspaces, 'packages')) {
    return workspaces.packages;
  }

  return workspaces;
};
