import { Schema } from 'effect';

import { TarballSchema } from '#src/shared/model/npm-records.ts';

/**
 * What the `Build` step made for one release: the target's workspace, the version and commit it was built from, and
 * the npm tarball. Every later step uses this artifact, never a rebuild; it becomes `artifact.json` beside the tarball
 * once the build and release stages run as separate jobs.
 */
export const ArtifactSchema = Schema.Struct({
  commit: Schema.NonEmptyString,
  tarball: TarballSchema,
  version: Schema.NonEmptyString,
  workspace: Schema.NonEmptyString,
});

/**
 * An artifact.
 */
export type Artifact = typeof ArtifactSchema.Type;
