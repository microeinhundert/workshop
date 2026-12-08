import { Schema } from 'effect';

/**
 * A git tag of the repository as GitHub holds it: its name and the commit it points at.
 */
export const TagRefSchema = Schema.Struct({
  commit: Schema.NonEmptyString,
  name: Schema.NonEmptyString,
});

/**
 * A tag.
 */
export type TagRef = typeof TagRefSchema.Type;

/**
 * A file attached to a GitHub Release, by the name GitHub shows it under.
 */
export const ReleaseAssetSchema = Schema.Struct({
  name: Schema.NonEmptyString,
});

/**
 * A release asset.
 */
export type ReleaseAsset = typeof ReleaseAssetSchema.Type;

/**
 * A GitHub Release, drafts included: the tag it is on, its title and body, whether it is still a draft or a
 * prerelease, and its assets.
 */
export const GitHubReleaseSchema = Schema.Struct({
  assets: Schema.Array(ReleaseAssetSchema),
  body: Schema.String,
  draft: Schema.Boolean,
  id: Schema.Int,
  name: Schema.String,
  prerelease: Schema.Boolean,
  tag: Schema.NonEmptyString,
});

/**
 * A GitHub Release.
 */
export type GitHubRelease = typeof GitHubReleaseSchema.Type;

/**
 * What creating a GitHub Release sends: the tag and the commit it targets, its title and body, and its flags.
 */
export interface ReleaseDraft {
  readonly body: string;
  readonly commit: string;
  readonly draft: boolean;
  /**
   * Always explicit, since GitHub otherwise makes a newly published release the latest.
   */
  readonly makeLatest: boolean;
  readonly name: string;
  readonly prerelease: boolean;
  readonly tag: string;
}

/**
 * A file to attach to a GitHub Release: the name to show and the file to upload.
 */
export interface AssetUpload {
  readonly file: string;
  readonly name: string;
}

/**
 * One status of a GitHub Deployment: its state and description, where a rejection carries its marker.
 */
export const DeploymentStatusSchema = Schema.Struct({
  description: Schema.String,
  state: Schema.Literals(['error', 'failure', 'inactive', 'in_progress', 'pending', 'queued', 'success']),
});

/**
 * A Deployment status.
 */
export type DeploymentStatus = typeof DeploymentStatusSchema.Type;

/**
 * A GitHub Deployment of a release into a lane: its environment (`<project>/<lane>`), the ref it deployed, the target
 * and version its payload names, and its statuses, newest first.
 */
export const DeploymentSchema = Schema.Struct({
  environment: Schema.NonEmptyString,
  id: Schema.Int,
  payload: Schema.Struct({
    target: Schema.NonEmptyString,
    version: Schema.NonEmptyString,
  }),
  ref: Schema.NonEmptyString,
  statuses: Schema.Array(DeploymentStatusSchema),
});

/**
 * A Deployment.
 */
export type Deployment = typeof DeploymentSchema.Type;

/**
 * An open pull request: its number, the branch it merges (`head`) into which (`base`), its title and its body.
 */
export const PullRequestSchema = Schema.Struct({
  base: Schema.NonEmptyString,
  body: Schema.String,
  head: Schema.NonEmptyString,
  number: Schema.Int,
  title: Schema.NonEmptyString,
});

/**
 * A pull request.
 */
export type PullRequest = typeof PullRequestSchema.Type;

/**
 * What opening a pull request sends: the branch it merges into which, its title and its body.
 */
export type PullRequestDraft = Omit<PullRequest, 'number'>;

/**
 * What updating a pull request sends: its new title and body.
 */
export type PullRequestText = Pick<PullRequest, 'body' | 'title'>;
