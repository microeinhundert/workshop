import { Schema } from 'effect';

/**
 * A manifest's map of dependencies, package name to range.
 */
const DependenciesSchema = Schema.Record(Schema.String, Schema.String).pipe(Schema.optionalKey);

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
 * The workspace globs a manifest declares: npm's and Yarn's array, or Yarn's `{ packages }`.
 */
const WorkspacesFieldSchema = Schema.Union([
  Schema.Array(Schema.String),
  Schema.Struct({
    packages: Schema.Array(Schema.String),
  }),
]);

/**
 * The fields of a manifest the repository's tools read, each optional.
 */
const MANIFEST_FIELDS = {
  dependencies: DependenciesSchema,
  devDependencies: DependenciesSchema,
  devEngines: Schema.Record(Schema.String, Schema.Unknown).pipe(Schema.optionalKey),
  exports: Schema.String.pipe(Schema.NullOr, Schema.Tree, Schema.optionalKey),
  name: Schema.String.pipe(Schema.optionalKey),
  optionalDependencies: DependenciesSchema,
  overrides: Schema.Record(Schema.String, Schema.Unknown).pipe(Schema.optionalKey),
  peerDependencies: DependenciesSchema,
  private: Schema.Boolean.pipe(Schema.optionalKey),
  repository: RepositoryFieldSchema.pipe(Schema.optionalKey),
  scripts: Schema.Record(Schema.String, Schema.String).pipe(Schema.optionalKey),
  version: Schema.String.pipe(Schema.optionalKey),
  workspaces: WorkspacesFieldSchema.pipe(Schema.optionalKey),
};

/**
 * A `package.json`, reduced to the fields the repository's tools read, each optional, so that a root manifest, a
 * package's and a fixture's decode alike: its name, version and privacy, its dependencies by kind and the root's
 * `overrides` (whose values may nest, so they stay unknown), its `exports` (a tree whose leaves are a target or `null`,
 * since a list of fallbacks and an object of subpaths or conditions may nest in any order), its `scripts`, its
 * `devEngines`, its `repository` and its `workspaces`. Every other key is ignored, so a manifest decodes whatever else
 * it holds.
 */
export const PackageManifestSchema = Schema.Struct(MANIFEST_FIELDS);

/**
 * A decoded `package.json`.
 */
export type PackageManifest = typeof PackageManifestSchema.Type;

/**
 * A workspace's `package.json`: a manifest with a name, which makes its folder a package.
 */
const WorkspaceManifestSchema = Schema.Struct({
  ...MANIFEST_FIELDS,
  name: Schema.String,
});

/**
 * Decodes the text of a `package.json`.
 */
export const decodeManifest = Schema.decodeEffect(Schema.fromJsonString(PackageManifestSchema));

/**
 * Decodes the text of a `package.json`; none when it is no JSON or no manifest.
 */
export const decodeManifestOption = Schema.decodeOption(Schema.fromJsonString(PackageManifestSchema));

/**
 * Decodes the text of a workspace's `package.json`, which must have a name.
 */
export const decodeWorkspaceManifest = Schema.decodeEffect(Schema.fromJsonString(WorkspaceManifestSchema));
