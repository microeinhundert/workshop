import { Schema } from 'effect';

/**
 * How far a changeset moves a package's version; `none` names the package without bumping it.
 */
export const BumpTypeSchema = Schema.Literals(['major', 'minor', 'none', 'patch']);

/**
 * A changeset's id: its file's name without `.md`, `pre/<name>` in the folder a prerelease train moves consumed
 * changesets to.
 */
export const ChangesetIdSchema = Schema.NonEmptyString.annotate({
  description: "A changeset's id, its file name without `.md`.",
  examples: ['brave-cats'],
});

/**
 * A pending changeset: a file of `.changeset/`, or one held in memory. An empty changeset (`changeset add --empty`)
 * names no package.
 */
export const PendingChangesetSchema = Schema.Struct({
  id: ChangesetIdSchema,
  releases: Schema.Array(
    Schema.Struct({
      name: Schema.NonEmptyString,
      type: BumpTypeSchema,
    }),
  ),
  summary: Schema.String,
});

/**
 * A pending changeset.
 */
export type PendingChangeset = typeof PendingChangesetSchema.Type;

/**
 * One package Changesets versions when it applies changesets: from its old version to its new one, a dependent of a
 * bumped package included.
 */
export const VersionBumpSchema = Schema.Struct({
  name: Schema.NonEmptyString,
  newVersion: Schema.NonEmptyString,
  oldVersion: Schema.NonEmptyString,
  type: Schema.Literals(['major', 'minor', 'patch']),
});

/**
 * A version bump.
 */
export type VersionBump = typeof VersionBumpSchema.Type;

/**
 * A version bump once applied: the workspace's folder relative to the repository root, and the changelog entry
 * Changesets wrote for the new version, without its heading.
 */
export const VersionedReleaseSchema = Schema.Struct({
  ...VersionBumpSchema.fields,
  changelog: Schema.String,
  folder: Schema.NonEmptyString,
});

/**
 * A versioned release.
 */
export type VersionedRelease = typeof VersionedReleaseSchema.Type;

/**
 * What Changesets' own `.changeset/pre.json` (`changeset pre enter <tag>`) says of its pre mode: `pre` while it runs,
 * `exit` once `changeset pre exit` ran, and the tag. release-kit never enters pre mode this way: a Project's train is
 * its configuration's `prerelease`.
 */
export const ChangesetsPreStateSchema = Schema.Struct({
  mode: Schema.Literals(['exit', 'pre']),
  tag: Schema.NonEmptyString,
});

/**
 * Changesets' pre state.
 */
export type ChangesetsPreState = typeof ChangesetsPreStateSchema.Type;
