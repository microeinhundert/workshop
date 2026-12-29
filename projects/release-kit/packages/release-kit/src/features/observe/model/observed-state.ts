import { Schema } from 'effect';

import { FilesTargetSchema, NpmTargetSchema, PagesTargetSchema } from '#src/features/config/model/release-config.ts';
import { DeploymentSchema, GitHubReleaseSchema, RecordedFileSchema } from '#src/shared/model/github-records.ts';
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
 * A release file of a version as observed: its name at the version and who builds it, and whether the GitHub Release on
 * the version's tag carries it whole; a half-uploaded one does not count.
 */
const ObservedFileSchema = Schema.Struct({
  ...RecordedFileSchema.fields,
  whole: Schema.Boolean,
});

/**
 * An observed release file.
 */
export type ObservedFile = typeof ObservedFileSchema.Type;

/**
 * A `files` target's durable state at one version: its release files, those its Deployment recorded or, before
 * one is made, those the configuration names; its tag and the GitHub Releases on it; its Deployment, and
 * whether one records its rejection, an npm target's of the same workspace included. `npmPublished` is given
 * where the workspace has an npm target, whose release the files are attached to: whether npm has published
 * the version. A version that is only staged is told apart from one npm lacks by nothing here, since only a
 * login shows staged versions, which neither the plan job nor a person who attaches a file needs to have.
 */
const ObservedFilesVersionSchema = Schema.Struct({
  deployment: Schema.Option(DeploymentSchema),
  files: Schema.Array(ObservedFileSchema),
  npmPublished: Schema.Boolean.pipe(Schema.optionalKey),
  rejected: Schema.Boolean,
  releases: Schema.Array(GitHubReleaseSchema),
  tag: ObservedVersionSchema.fields.tag,
  version: Schema.NonEmptyString,
});

/**
 * An observed version of a `files` target.
 */
export type ObservedFilesVersion = typeof ObservedFilesVersionSchema.Type;

/**
 * A `files` target's durable state: its manifest's version as {@link ObservedFilesVersionSchema}
 * reads it, `earlier`, the other versions with a Deployment and none that says they are released
 * (open, failed or rejected), which a newer version never blocks, and its Deployments in the
 * Project's lanes, newest first within each lane, without those of another target of its workspace.
 */
const ObservedFilesSchema = Schema.Struct({
  ...ObservedFilesVersionSchema.fields,
  deployments: Schema.Array(DeploymentSchema),
  earlier: Schema.Array(ObservedFilesVersionSchema),
  kind: FilesTargetSchema.fields.kind,
  workspace: Schema.NonEmptyString,
});

/**
 * An observed `files` target.
 */
export type ObservedFiles = typeof ObservedFilesSchema.Type;

/**
 * What the Project's lanes still record of a `files` target the configuration no longer has: its versions that no
 * Deployment says are released, each with the files its Deployment recorded, and its Deployments, newest first within
 * each lane. `heldByNpm` names those of them that npm's Deployments name too where the npm target of the workspace is
 * gone as well: npm may hold such a version, which nothing of the Project then settles.
 */
const RemovedFilesSchema = Schema.Struct({
  deployments: Schema.Array(DeploymentSchema),
  heldByNpm: Schema.Array(Schema.NonEmptyString),
  versions: Schema.Array(ObservedFilesVersionSchema),
  workspace: Schema.NonEmptyString,
});

/**
 * What is still recorded of a removed `files` target.
 */
export type RemovedFiles = typeof RemovedFilesSchema.Type;

/**
 * One Project's durable state as `observe` reads it in one snapshot: the commit the run is on, the repository's default
 * branch, each npm target's release facts, each Pages target's (`sites`) and each `files` target's (`files`), what is
 * left of removed `files` targets (`removedFiles`, given only where something is), and the Project's workspaces its
 * pending changesets bump (`bumped`), whose new versions wait for the release pull request that versions them. A
 * `status` whose read of the Deployments GitHub refused has no Deployments, and `deploymentsUnread` says why.
 */
const ObservedStateSchema = Schema.Struct({
  bumped: Schema.Array(Schema.NonEmptyString),
  commit: Schema.NonEmptyString,
  defaultBranch: Schema.NonEmptyString,
  deploymentsUnread: Schema.optionalKey(Schema.NonEmptyString),
  files: Schema.Array(ObservedFilesSchema),
  removedFiles: Schema.optionalKey(Schema.Array(RemovedFilesSchema)),
  sites: Schema.Array(ObservedSiteSchema),
  targets: Schema.Array(ObservedNpmTargetSchema),
});

/**
 * An observed state.
 */
export type ObservedState = typeof ObservedStateSchema.Type;
