import { Schema } from 'effect';

import { NpmTargetSchema, PagesTargetSchema } from '#src/features/config/model/release-config.ts';
import { DeploymentSchema, GitHubReleaseSchema } from '#src/shared/model/github-records.ts';
import { RegistryVersionSchema } from '#src/shared/model/npm-records.ts';

/**
 * An npm target's durable state at one version: the release's tag (its name, and the commit it points at where it
 * exists), the GitHub Releases on it, the version on the registry, whether a Deployment of the Project recorded the
 * version as rejected, and the version's Deployment into its release lane, where one was made.
 */
const ObservedVersionSchema = Schema.Struct({
  deployment: Schema.Option(DeploymentSchema),
  registry: Schema.Option(RegistryVersionSchema),
  rejected: Schema.Boolean,
  releases: Schema.Array(GitHubReleaseSchema),
  tag: Schema.Struct({
    commit: Schema.Option(Schema.NonEmptyString),
    name: Schema.NonEmptyString,
  }),
  version: Schema.NonEmptyString,
});

/**
 * An observed version.
 */
export type ObservedVersion = typeof ObservedVersionSchema.Type;

/**
 * An npm target's durable state: its manifest's version as {@link ObservedVersionSchema} reads it, `earlier`, the other
 * versions whose Deployment is still open (awaiting approval or being finished) or rejected, which a newer version
 * never blocks, every version the registry has published of the package, its dist-tags (each lane's current release)
 * and its Deployments in the Project's lanes, newest first within each lane (each lane's intended release and history).
 */
const ObservedNpmTargetSchema = Schema.Struct({
  ...ObservedVersionSchema.fields,
  deployments: Schema.Array(DeploymentSchema),
  distTags: Schema.Record(Schema.String, Schema.NonEmptyString),
  earlier: Schema.Array(ObservedVersionSchema),
  kind: NpmTargetSchema.fields.kind,
  published: Schema.Array(Schema.NonEmptyString),
  workspace: Schema.NonEmptyString,
});

/**
 * An observed npm target.
 */
export type ObservedNpmTarget = typeof ObservedNpmTargetSchema.Type;

/**
 * A Pages target's durable state: its manifest's version, the release's tag (its name, and the commit it points at
 * where it exists), the GitHub Releases on it (whose site build a deployment unpacks), and the target's Deployments in
 * the Project's lanes, newest first within each lane (each lane's intended release and history).
 */
const ObservedSiteSchema = Schema.Struct({
  deployments: Schema.Array(DeploymentSchema),
  kind: PagesTargetSchema.fields.kind,
  releases: Schema.Array(GitHubReleaseSchema),
  tag: ObservedVersionSchema.fields.tag,
  version: Schema.NonEmptyString,
  workspace: Schema.NonEmptyString,
});

/**
 * An observed Pages target.
 */
export type ObservedSite = typeof ObservedSiteSchema.Type;

/**
 * One Project's durable state as `observe` reads it in one snapshot: the commit the run is on, the repository's
 * default branch, each npm target's release facts and each Pages target's (`sites`), and the Project's workspaces its
 * pending changesets bump (`bumped`), whose new versions wait for the release pull request that versions them. A
 * `status` whose read of the Deployments GitHub refused has no Deployments, and `deploymentsUnread` says why.
 */
const ObservedStateSchema = Schema.Struct({
  bumped: Schema.Array(Schema.NonEmptyString),
  commit: Schema.NonEmptyString,
  defaultBranch: Schema.NonEmptyString,
  deploymentsUnread: Schema.optionalKey(Schema.NonEmptyString),
  sites: Schema.Array(ObservedSiteSchema),
  targets: Schema.Array(ObservedNpmTargetSchema),
});

/**
 * An observed state.
 */
export type ObservedState = typeof ObservedStateSchema.Type;
