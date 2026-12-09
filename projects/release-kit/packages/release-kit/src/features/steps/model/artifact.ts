import { Schema } from 'effect';

import { TarballSchema } from '#src/shared/model/npm-records.ts';

/**
 * What the `Build` step made for one release: the target (its kind and workspace), the version and commit it was built
 * from, and the npm tarball. Every later step uses this artifact, never a rebuild.
 */
export const ArtifactSchema = Schema.Struct({
  commit: Schema.NonEmptyString,
  kind: Schema.Literal('npm'),
  tarball: TarballSchema,
  version: Schema.NonEmptyString,
  workspace: Schema.NonEmptyString,
});

/**
 * An artifact.
 */
export type Artifact = typeof ArtifactSchema.Type;

/**
 * What the `Build` step made for one release of a Pages target: the target (its kind and workspace), the version and
 * commit it was built from, and the site's gzipped tarball, which the release attaches to its GitHub Release and every
 * deployment unpacks.
 */
export const SiteArtifactSchema = Schema.Struct({
  commit: Schema.NonEmptyString,
  kind: Schema.Literal('pages'),
  site: Schema.Struct({
    file: Schema.NonEmptyString,
  }),
  version: Schema.NonEmptyString,
  workspace: Schema.NonEmptyString,
});

/**
 * A site artifact.
 */
export type SiteArtifact = typeof SiteArtifactSchema.Type;

/**
 * What a build made, of any kind: an npm tarball ({@link Artifact}) or a site ({@link SiteArtifact}).
 */
export type BuiltArtifact = Artifact | SiteArtifact;

/**
 * Whether an artifact was built of a workspace's version.
 */
export const builtOf = (artifact: BuiltArtifact, version: { readonly version: string; readonly workspace: string }) => {
  return artifact.workspace === version.workspace && artifact.version === version.version;
};

/**
 * The content digest of an artifact's file, `sha256:<hex>`.
 */
const DIGEST = Schema.String.check(Schema.isPattern(/^sha256:[0-9a-f]{64}$/u));

/**
 * An npm artifact's `artifact.json`.
 */
export const NpmArtifactFileSchema = Schema.Struct({
  commit: Schema.NonEmptyString,
  digest: DIGEST,
  tarball: TarballSchema,
  target: Schema.Struct({
    kind: Schema.Literal('npm'),
    workspace: Schema.NonEmptyString,
  }),
  version: Schema.NonEmptyString,
});

/**
 * A site artifact's `artifact.json`: the site's tarball named relative to the folder.
 */
const SiteArtifactFileSchema = Schema.Struct({
  commit: Schema.NonEmptyString,
  digest: DIGEST,
  site: SiteArtifactSchema.fields.site,
  target: Schema.Struct({
    kind: Schema.Literal('pages'),
    workspace: Schema.NonEmptyString,
  }),
  version: Schema.NonEmptyString,
});

/**
 * An artifact's `artifact.json`, written beside its file by the build stage and read by every later job of the
 * reusable workflow: the target, the version, the commit it was built from and the content digest of its file
 * (`sha256:<hex>`), which the publish and release jobs check before they use it, and the tarball's record (for a site,
 * the site's tarball), its file named relative to the folder.
 */
export const ArtifactFileSchema = Schema.Union([NpmArtifactFileSchema, SiteArtifactFileSchema]);

/**
 * An artifact file.
 */
export type ArtifactFile = typeof ArtifactFileSchema.Type;
