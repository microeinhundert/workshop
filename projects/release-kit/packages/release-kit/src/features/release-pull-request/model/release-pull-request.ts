import { Array, Function, Option, pipe, String } from 'effect';

import type { VersionedRelease } from '#src/shared/model/changeset.ts';

/**
 * A release pull request as release-kit opens or updates it: the branch it is rewritten on, its title and its body.
 */
export interface ReleasePullRequest {
  readonly body: string;
  readonly branch: string;
  readonly title: string;
}

/**
 * The branch of a Project's release pull request, named after the Project as Changesets' own action names its one.
 */
export const releaseBranch = (project: string) => {
  return String.concat('changeset-release/', project);
};

/**
 * A release as the title names it: its package and new version.
 */
const releaseName = (release: VersionedRelease) => {
  return `${release.name} ${release.newVersion}`;
};

/**
 * The section of the body for one release: its package and version as a heading, then its changelog entry.
 */
const releaseSection = (release: VersionedRelease) => {
  const entry = String.isNonEmpty(release.changelog) ? release.changelog : 'No changelog entry.';

  return `## ${releaseName(release)}\n\n${entry}`;
};

/**
 * The release pull request of a Project for the releases versioning its changesets made: on `changeset-release/<name>`,
 * titled "Release <name>" (with a prerelease train's tag in parentheses) and the new versions, and described by each
 * release's changelog entry.
 */
export const releasePullRequest = (project: string, prerelease: Option.Option<string>, releases: readonly VersionedRelease[]): ReleasePullRequest => {
  const train = Option.match(prerelease, {
    onNone: Function.constant(''),
    onSome: (tag) => {
      return ` (${tag})`;
    },
  });

  const versions = pipe(releases, Array.map(releaseName), Array.join(', '));
  const sections = pipe(releases, Array.map(releaseSection), Array.join('\n\n'));
  const intro = `Merging this pull request releases ${project}: the versions and changelog entries below. release-kit rewrites it from the default branch on every run while ${project} has pending changesets.`;

  return {
    body: `${intro}\n\n${sections}`,
    branch: releaseBranch(project),
    title: `Release ${project}${train}: ${versions}`,
  };
};
