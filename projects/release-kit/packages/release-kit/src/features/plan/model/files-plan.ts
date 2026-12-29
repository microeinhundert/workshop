import { Array, type Predicate, Schema, Struct } from 'effect';

import { LaneNameSchema } from '#src/features/config/model/release-config.ts';
import { RecordedFileSchema } from '#src/shared/model/github-records.ts';

/**
 * The publication of a version of a `files` target whose gate is open: the release files its
 * Deployment records, its lane, and `newer`, the newest version released or already published
 * there where that is a newer one, which then keeps the lane's place and the latest badge.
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
 * The release of a `files` target's manifest version a run makes: tagged and drafted from the run's commit in
 * its lane, with the release files its draft still lacks, by their names at the version: those the workflow
 * builds (`files`), which the run attaches, and those a person attaches from their machine (`awaited`), for
 * which the draft then waits. `drafted` is whether the version has its tag and its draft already, as far as
 * the job sees: one that only reads contents sees no draft. `newer` is a publication's, for the deploy job
 * that finds the last file attached while it settles the version. `npmPublished` is given beside an npm
 * target of the workspace: whether npm has published the version, for which the draft waits as well.
 */
export const FileReleaseSchema = Schema.Struct({
  ...FilePublicationSchema.fields,
  awaited: Schema.Array(Schema.NonEmptyString),
  commit: Schema.NonEmptyString,
  drafted: Schema.Boolean,
  files: Schema.Array(Schema.NonEmptyString),
  npmPublished: Schema.Boolean.pipe(Schema.optionalKey),
});

/**
 * A file release.
 */
export type FileRelease = typeof FileReleaseSchema.Type;

/**
 * Whether a run has something to tag, draft or attach for a release of files. One without
 * such work only waits, for a person or for npm, and its deploy leg settles it alone.
 */
export const isToBeMade: Predicate.Predicate<FileRelease> = ({ drafted, files }) => {
  return !drafted || Array.isReadonlyArrayNonEmpty(files);
};

/**
 * A rejected version of a `files` target of which something is left that the run clears: its draft GitHub Release,
 * which it deletes, or an open Deployment where npm's records the rejection, which it closes.
 */
export const FileRejectionSchema = Schema.Struct(Struct.pick(FilePublicationSchema.fields, ['lane', 'prerelease', 'tag', 'version', 'workspace']));

/**
 * A file rejection.
 */
export type FileRejection = typeof FileRejectionSchema.Type;

/**
 * A version of a `files` target tagged on another commit than the run's, whose draft
 * waits for files a person attaches: their names (`files`), and beside an npm target
 * whether npm has published it (`npmPublished`), which says how it can still be given up.
 */
export const WaitingFilesSchema = Schema.Struct({
  ...FileRejectionSchema.fields,
  files: Schema.Array(Schema.NonEmptyString),
  npmPublished: Schema.Boolean.pipe(Schema.optionalKey),
});

/**
 * A version waiting for a person's files.
 */
export type WaitingFiles = typeof WaitingFilesSchema.Type;

/**
 * What a plan does about the Project's `files` targets: the versions it builds, tags, drafts and attaches files to, the
 * complete drafts it publishes, the rejected versions it clears the rest of, the versions of other commits that wait
 * for a person's files, and the notices a person should read.
 */
export interface FilePlan {
  readonly filePublications: readonly FilePublication[];
  readonly fileReleases: readonly FileRelease[];
  readonly notices: readonly string[];
  readonly rejectedFiles: readonly FileRejection[];
  readonly waitingFiles: readonly WaitingFiles[];
}

/**
 * The plan of no work on files, with which every plan starts.
 */
export const NO_FILES: FilePlan = {
  filePublications: [],
  fileReleases: [],
  notices: [],
  rejectedFiles: [],
  waitingFiles: [],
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
    waitingFiles: Array.appendAll(one.waitingFiles, other.waitingFiles),
  };
};
