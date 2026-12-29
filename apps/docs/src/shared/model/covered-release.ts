import { Schema } from 'effect';

/**
 * The release a project's docs describe: the public npm package they document and its version. A deployed sub-site
 * covers the version npm's `latest` names, since it is built from the commit that version was published from; a build
 * of any other checkout covers the version the package's manifest has there.
 */
export const CoveredRelease = Schema.Struct({
  package: Schema.NonEmptyString,
  version: Schema.NonEmptyString,
});

/**
 * The release a project's docs describe.
 */
export type CoveredRelease = typeof CoveredRelease.Type;

/**
 * The file at the deployment's root that lists the release each sub-site describes, which the check of drift reads
 * from the site that is online.
 */
export const RELEASES_FILE = 'releases.json';

/**
 * The release a deployed sub-site describes, with the project it is served under.
 */
export const DeployedRelease = Schema.Struct({
  ...CoveredRelease.fields,
  project: Schema.NonEmptyString,
});

/**
 * The release a deployed sub-site describes.
 */
export type DeployedRelease = typeof DeployedRelease.Type;

/**
 * The text of {@link RELEASES_FILE}, from the releases the deployment's sub-sites describe.
 */
export const encodeDeployedReleases = Schema.encodeEffect(
  Schema.fromJsonString(Schema.Array(DeployedRelease), {
    space: 2,
  }),
);

/**
 * The releases a deployment's sub-sites describe, read from the text of {@link RELEASES_FILE}.
 */
export const decodeDeployedReleases = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Array(DeployedRelease)));
