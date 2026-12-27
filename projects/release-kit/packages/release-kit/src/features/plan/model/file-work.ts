import { Array, Schema, Struct } from 'effect';

import { LaneNameSchema } from '#src/features/config/model/release-config.ts';
import { RecordedFileSchema } from '#src/shared/model/github-records.ts';

/**
 * The release of a `files` target's manifest version a run makes: tagged and drafted from the run's commit in its lane,
 * and the release files the workflow builds that its draft still lacks, by their names at the version.
 */
export const FileReleaseSchema = Schema.Struct({
  commit: Schema.NonEmptyString,
  files: Schema.Array(Schema.NonEmptyString),
  lane: LaneNameSchema,
  prerelease: Schema.Boolean,
  tag: Schema.NonEmptyString,
  version: Schema.NonEmptyString,
  workspace: Schema.NonEmptyString,
});

/**
 * A file release.
 */
export type FileRelease = typeof FileReleaseSchema.Type;

/**
 * The publication of a version of a `files` target whose gate is open: the release files its Deployment records, its
 * lane, and `newer`, the newest version released or already published there where that is a newer one, which then keeps
 * the lane's place and the latest badge.
 */
export const FilePublicationSchema = Schema.Struct({
  files: Schema.Array(RecordedFileSchema),
  lane: LaneNameSchema,
  newer: Schema.NonEmptyString.pipe(Schema.optionalKey),
  prerelease: Schema.Boolean,
  tag: Schema.NonEmptyString,
  version: Schema.NonEmptyString,
  workspace: Schema.NonEmptyString,
});

/**
 * A file publication.
 */
export type FilePublication = typeof FilePublicationSchema.Type;

/**
 * A rejected version of a `files` target whose draft GitHub Release is left, which the run deletes.
 */
export const FileRejectionSchema = Schema.Struct(Struct.pick(FilePublicationSchema.fields, ['lane', 'prerelease', 'tag', 'version', 'workspace']));

/**
 * A file rejection.
 */
export type FileRejection = typeof FileRejectionSchema.Type;

/**
 * What a plan does about the Project's `files` targets: the versions it builds, tags, drafts and attaches files to, the
 * complete drafts it publishes, the drafts of rejected versions it deletes, and the notices a person should read.
 */
export interface FilePlan {
  readonly filePublications: readonly FilePublication[];
  readonly fileReleases: readonly FileRelease[];
  readonly notices: readonly string[];
  readonly rejectedFiles: readonly FileRejection[];
}

/**
 * The plan of no work on files, with which every plan starts.
 */
export const NO_FILES: FilePlan = {
  filePublications: [],
  fileReleases: [],
  notices: [],
  rejectedFiles: [],
};

/**
 * A plan that only notes something.
 */
export const onlyNoting = (...notices: readonly string[]): FilePlan => {
  return {
    ...NO_FILES,
    notices,
  };
};

/**
 * Two file plans as one.
 */
export const combined = (one: FilePlan, other: FilePlan): FilePlan => {
  return {
    filePublications: Array.appendAll(one.filePublications, other.filePublications),
    fileReleases: Array.appendAll(one.fileReleases, other.fileReleases),
    notices: Array.appendAll(one.notices, other.notices),
    rejectedFiles: Array.appendAll(one.rejectedFiles, other.rejectedFiles),
  };
};
