import { Schema } from 'effect';

import { NpmTargetSchema } from '#src/features/config/model/release-config.ts';
import { GitHubReleaseSchema } from '#src/shared/model/github-records.ts';
import { RegistryVersionSchema } from '#src/shared/model/npm-records.ts';

/**
 * An npm target's durable state at its manifest's version: the release's tag (its name, and the commit it points at
 * where it exists), the GitHub Releases on it, the version on the registry, every version the registry has published
 * of the package, and whether a Deployment of the Project recorded the version as rejected.
 */
export const ObservedNpmTargetSchema = Schema.Struct({
  kind: NpmTargetSchema.fields.kind,
  published: Schema.Array(Schema.NonEmptyString),
  registry: Schema.Option(RegistryVersionSchema),
  rejected: Schema.Boolean,
  releases: Schema.Array(GitHubReleaseSchema),
  tag: Schema.Struct({
    commit: Schema.Option(Schema.NonEmptyString),
    name: Schema.NonEmptyString,
  }),
  version: Schema.NonEmptyString,
  workspace: Schema.NonEmptyString,
});

/**
 * An observed npm target.
 */
export type ObservedNpmTarget = typeof ObservedNpmTargetSchema.Type;

/**
 * One Project's durable state as `observe` reads it in one snapshot: the commit the run is on, the repository's
 * default branch, and each npm target's release facts. Lanes' current releases, pending changesets, the open release
 * pull request and the workspace graph join it with the tickets that read them.
 */
export const ObservedStateSchema = Schema.Struct({
  commit: Schema.NonEmptyString,
  defaultBranch: Schema.NonEmptyString,
  targets: Schema.Array(ObservedNpmTargetSchema),
});

/**
 * An observed state.
 */
export type ObservedState = typeof ObservedStateSchema.Type;
