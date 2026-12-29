import { Array, Option, Schema, String } from 'effect';

/**
 * A git tag of the repository as GitHub holds it: its name and the commit it points at.
 */
const TagRefSchema = Schema.Struct({
  commit: Schema.NonEmptyString,
  name: Schema.NonEmptyString,
});

/**
 * A tag.
 */
export type TagRef = typeof TagRefSchema.Type;

/**
 * A file attached to a GitHub Release, by the name GitHub shows it under, whether whole
 * or not ({@link isUploaded}): its size in bytes, the content digest GitHub recorded at
 * its upload (`sha256:<hex>`), none for an asset uploaded before GitHub recorded digests,
 * when it was uploaded, and the login of who uploaded it, none where the account is gone.
 */
const ReleaseAssetSchema = Schema.Struct({
  createdAt: Schema.DateTimeUtc,
  digest: Schema.Option(Schema.NonEmptyString),
  id: Schema.Int,
  name: Schema.NonEmptyString,
  size: Schema.Int,
  state: Schema.NonEmptyString,
  uploader: Schema.Option(Schema.NonEmptyString),
});

/**
 * A release asset.
 */
export type ReleaseAsset = typeof ReleaseAssetSchema.Type;

/**
 * Whether GitHub holds an asset whole. An upload that broke off may leave the asset's name without its bytes, in the
 * state `starter`; GitHub's schema also knows `open`. Only `uploaded` counts, so a state GitHub adds later does not.
 */
export const isUploaded = (asset: ReleaseAsset) => {
  return asset.state === 'uploaded';
};

/**
 * A GitHub Release, drafts included: the tag it is on, its title and
 * body, whether it is still a draft or a prerelease, and its assets.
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
 * The file of a name a release carries whole; none where it has none of that name, or only a half-uploaded one.
 */
export const wholeAsset = (release: GitHubRelease, name: string) => {
  return Array.findFirst(release.assets, (asset) => {
    return asset.name === name && isUploaded(asset);
  });
};

/**
 * Whether a release carries a file of a name whole ({@link wholeAsset}).
 */
export const carriesAsset = (release: GitHubRelease, name: string) => {
  return Option.isSome(wholeAsset(release, name));
};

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
 * How far an upload is, in bytes: those handed to the connection so far, of the file's size.
 */
export interface UploadProgress {
  readonly sent: number;
  readonly size: number;
}

/**
 * The most characters GitHub's REST API takes in a Deployment status's description.
 */
export const DESCRIPTION_LIMIT = 140;

/**
 * A Deployment status's description within {@link DESCRIPTION_LIMIT}: as it is where it
 * fits, else cut to the limit with an ellipsis as its last character, so that a description
 * built from a failure message or a long scoped name never makes the status write fail.
 */
export const statusDescription = (description: string) => {
  if (String.length(description) <= DESCRIPTION_LIMIT) {
    return description;
  }

  return `${String.slice(description, 0, DESCRIPTION_LIMIT - 1)}…`;
};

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
 * A release file a version was released with, as its Deployment records it:
 * its name at the version, and whether the workflow or a person builds it.
 */
export const RecordedFileSchema = Schema.Struct({
  builder: Schema.Literals(['person', 'workflow']),
  name: Schema.NonEmptyString,
});

/**
 * A recorded release file.
 */
export type RecordedFile = typeof RecordedFileSchema.Type;

/**
 * What a Deployment's payload records: the target (its workspace's package name) and version deployed,
 * the id of the workflow run that made the Deployment, and the platform handle captured at publishing
 * (on npm `<name>@<version>`), which a rollback deploys. The Deployment of a `files` target also has
 * its `kind`, which keeps it apart from those of another target of the workspace, and its `files`, so
 * that a later change of the configuration never changes which files the version is made of.
 */
export const DeploymentPayloadSchema = Schema.Struct({
  files: Schema.Array(RecordedFileSchema).pipe(Schema.optionalKey),
  handle: Schema.NonEmptyString,
  kind: Schema.Literal('files').pipe(Schema.optionalKey),
  run: Schema.NonEmptyString,
  target: Schema.NonEmptyString,
  version: Schema.NonEmptyString,
});

/**
 * A GitHub Deployment of a release into a lane: its environment (`<project>/<lane>`), the ref it deployed (the
 * release's tag), its payload, and its statuses, newest first.
 */
export const DeploymentSchema = Schema.Struct({
  environment: Schema.NonEmptyString,
  id: Schema.Int,
  payload: DeploymentPayloadSchema,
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
const PullRequestSchema = Schema.Struct({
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

/**
 * What creating a Deployment sends: the environment (`<project>/<lane>`), the ref (the release's tag) and the payload.
 * The live layer sends `auto_merge: false` and `required_contexts: []` with it.
 */
export type DeploymentRequest = Pick<Deployment, 'environment' | 'payload' | 'ref'>;

/**
 * What publishing a draft GitHub Release sends beside `draft: false`:
 * `make_latest`, always explicit, and the prerelease flag.
 */
export interface ReleasePublication {
  readonly makeLatest: boolean;
  readonly prerelease: boolean;
}

/**
 * A manual run to start (`workflow_dispatch`): the workflow file, by its path in the repository
 * (`.github/workflows/<name>.yml`), and the branch it runs on.
 */
export interface WorkflowDispatch {
  readonly ref: string;
  readonly workflow: string;
}
