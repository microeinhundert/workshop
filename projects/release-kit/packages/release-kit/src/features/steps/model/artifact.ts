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
 * An artifact's `artifact.json`, written beside its file by the build stage and read by every later job of the
 * reusable workflow: the target, the version, the commit it was built from and the content digest of its file
 * (`sha256:<hex>`), which the publish and release jobs check before they use it, and the tarball's record, its file named
 * relative to the folder.
 */
export const ArtifactFileSchema = Schema.Struct({
  commit: Schema.NonEmptyString,
  digest: Schema.String.check(Schema.isPattern(/^sha256:[0-9a-f]{64}$/u)),
  tarball: TarballSchema,
  target: Schema.Struct({
    kind: Schema.Literal('npm'),
    workspace: Schema.NonEmptyString,
  }),
  version: Schema.NonEmptyString,
});

/**
 * An artifact file.
 */
export type ArtifactFile = typeof ArtifactFileSchema.Type;
