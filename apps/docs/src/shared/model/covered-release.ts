import { Option, Schema } from 'effect';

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
 * The version a package's manifest has before its first release.
 */
const UNRELEASED_VERSION = '0.0.0';

/**
 * Whether a package has a release to install: its manifest starts at `0.0.0`, which npm never holds. The deployment
 * leaves such a package out, so its docs are seen only where they are built from a checkout.
 */
export const isReleased = ({ version }: CoveredRelease): boolean => {
  return version !== UNRELEASED_VERSION;
};

/**
 * The covered version as a page shows it beside the project's name; says so where the package has no release yet.
 */
export const versionLabel = (release: CoveredRelease): string => {
  if (!isReleased(release)) {
    return 'Unreleased';
  }

  return `v${release.version}`;
};

/**
 * What the docs say of the version they cover, as Markdown, for a coding agent; none for a project without a package.
 */
export const coverageText = (release: CoveredRelease | undefined): Option.Option<string> => {
  return Option.map(Option.fromUndefinedOr(release), (covered) => {
    if (!isReleased(covered)) {
      return `\`${covered.package}\` has no release on npm yet. Its install commands work from the first release on.`;
    }

    return `Covers version ${covered.version} of \`${covered.package}\`.`;
  });
};

/**
 * The file at the deployment's root that lists the release each sub-site
 * describes, which the check of drift reads from the site that is online.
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
export const decodeDeployedReleases = Schema.decodeEffect(Schema.fromJsonString(Schema.Array(DeployedRelease)));
