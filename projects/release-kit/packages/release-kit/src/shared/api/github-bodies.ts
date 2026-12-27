import { Array, Option, Schema, Struct } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';

import { DeploymentPayloadSchema, DeploymentStatusSchema, type GitHubRelease, type ReleaseAsset } from '#src/shared/model/github-records.ts';

/**
 * The repository as GitHub describes it, of which release-kit reads the default branch.
 */
const RepositoryBodySchema = Schema.Struct({
  default_branch: Schema.NonEmptyString,
});

/**
 * A git reference (`GET /git/ref/tags/<name>`): the object it points at, a commit for a lightweight tag, a tag object
 * for an annotated one.
 */
export const RefBodySchema = Schema.Struct({
  object: Schema.Struct({
    sha: Schema.NonEmptyString,
    type: Schema.String,
  }),
});

/**
 * An annotated tag object (`GET /git/tags/<sha>`): the commit it tags.
 */
const TagObjectBodySchema = Schema.Struct({
  object: Schema.Struct({
    sha: Schema.NonEmptyString,
  }),
});

/**
 * A release asset as the REST API answers it, its state any text: GitHub documents `uploaded` and `open` and names
 * `starter` for an upload that broke off.
 */
const AssetBodySchema = Schema.Struct({
  created_at: Schema.DateTimeUtcFromString,
  digest: Schema.NullOr(Schema.NonEmptyString).pipe(Schema.optionalKey),
  id: Schema.Int,
  name: Schema.NonEmptyString,
  size: Schema.Int,
  state: Schema.NonEmptyString,
  uploader: Schema.NullOr(
    Schema.Struct({
      login: Schema.NonEmptyString,
    }),
  ).pipe(Schema.optionalKey),
});

/**
 * A GitHub Release as the REST API answers it.
 */
const ReleaseBodySchema = Schema.Struct({
  assets: Schema.Array(AssetBodySchema),
  body: Schema.NullOr(Schema.String),
  draft: Schema.Boolean,
  id: Schema.Int,
  name: Schema.NullOr(Schema.String),
  prerelease: Schema.Boolean,
  tag_name: Schema.NonEmptyString,
  upload_url: Schema.NonEmptyString,
});

/**
 * A release as the REST API answers it.
 */
type ReleaseBody = typeof ReleaseBodySchema.Type;

/**
 * A Deployment as the REST API answers it, its payload anything a tool put there.
 */
const DeploymentBodySchema = Schema.Struct({
  environment: Schema.NonEmptyString,
  id: Schema.Int,
  payload: Schema.Unknown,
  ref: Schema.NonEmptyString,
});

/**
 * A Deployment as the REST API answers it.
 */
export type DeploymentBody = typeof DeploymentBodySchema.Type;

/**
 * A Deployment status as the REST API answers it.
 */
const StatusBodySchema = Schema.Struct({
  description: Schema.NullOr(Schema.String),
  state: DeploymentStatusSchema.fields.state,
});

/**
 * The repository's GitHub Pages site as the REST API answers it, of which release-kit reads the address it is served
 * at and how it is built (`workflow` or `legacy`, null for a site that predates the field).
 */
const PagesBodySchema = Schema.Struct({
  build_type: Schema.NullOr(Schema.String).pipe(Schema.optionalKey),
  html_url: Schema.NonEmptyString,
});

/**
 * The body of `POST /releases`, `make_latest` always explicit.
 */
const CreateReleaseBodySchema = Schema.Struct({
  body: Schema.String,
  draft: Schema.Boolean,
  make_latest: Schema.Literals(['false', 'true']),
  name: Schema.String,
  prerelease: Schema.Boolean,
  tag_name: Schema.String,
  target_commitish: Schema.String,
});

/**
 * The body of `POST /git/refs`.
 */
const CreateRefBodySchema = Schema.Struct({
  ref: Schema.String,
  sha: Schema.String,
});

/**
 * Reads the repository.
 */
export const decodeRepository = HttpClientResponse.schemaBodyJson(RepositoryBodySchema);

/**
 * Reads a git reference.
 */
export const decodeRef = HttpClientResponse.schemaBodyJson(RefBodySchema);

/**
 * Reads an annotated tag object.
 */
export const decodeTagObject = HttpClientResponse.schemaBodyJson(TagObjectBodySchema);

/**
 * Reads a release.
 */
export const decodeRelease = HttpClientResponse.schemaBodyJson(ReleaseBodySchema);

/**
 * Reads a page of releases.
 */
export const decodeReleases = HttpClientResponse.schemaBodyJson(Schema.Array(ReleaseBodySchema));

/**
 * Reads the GitHub Pages site.
 */
export const decodePages = HttpClientResponse.schemaBodyJson(PagesBodySchema);

/**
 * Reads a Deployment.
 */
export const decodeDeployment = HttpClientResponse.schemaBodyJson(DeploymentBodySchema);

/**
 * Reads a page of Deployments.
 */
export const decodeDeployments = HttpClientResponse.schemaBodyJson(Schema.Array(DeploymentBodySchema));

/**
 * Reads a Deployment's statuses.
 */
export const decodeStatuses = HttpClientResponse.schemaBodyJson(Schema.Array(StatusBodySchema));

/**
 * Reads an uploaded asset.
 */
export const decodeAsset = HttpClientResponse.schemaBodyJson(AssetBodySchema);

/**
 * Reads a Deployment's payload as release-kit's (its target, version, run and handle), none for a Deployment another
 * tool made.
 */
export const decodePayload = Schema.decodeUnknownOption(DeploymentPayloadSchema);

/**
 * Sets the body of `POST /releases`.
 */
export const encodeCreateRelease = HttpClientRequest.schemaBodyJson(CreateReleaseBodySchema);

/**
 * Sets the body of `POST /git/refs`.
 */
export const encodeCreateRef = HttpClientRequest.schemaBodyJson(CreateRefBodySchema);

/**
 * A release asset of the REST API as release-kit's record.
 */
export const assetOf = (body: typeof AssetBodySchema.Type): ReleaseAsset => {
  return {
    createdAt: body.created_at,
    digest: Option.fromNullishOr(body.digest),
    id: body.id,
    name: body.name,
    size: body.size,
    state: body.state,
    uploader: Option.map(Option.fromNullishOr(body.uploader), Struct.get('login')),
  };
};

/**
 * A release of the REST API as release-kit's record.
 */
export const releaseOf = (body: ReleaseBody): GitHubRelease => {
  return {
    assets: Array.map(body.assets, assetOf),
    body: body.body ?? '',
    draft: body.draft,
    id: body.id,
    name: body.name ?? '',
    prerelease: body.prerelease,
    tag: body.tag_name,
  };
};
