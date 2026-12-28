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
 * What a release pull request holds beside its releases: the tag of the Project's prerelease train while one runs, and
 * whether it holds follow-on releases only, which ship nothing hand-written.
 */
interface ReleaseContents {
  readonly followOnOnly: boolean;
  readonly prerelease: Option.Option<string>;
}

/**
 * The contents of a release pull request of hand-written changesets, outside a prerelease train.
 */
export const HAND_WRITTEN: ReleaseContents = {
  followOnOnly: false,
  prerelease: Option.none(),
};

/**
 * The words in a title's parentheses: a prerelease train's tag, and "follow-on only" where it holds nothing else; no
 * parentheses without either.
 */
const qualifiers = ({ followOnOnly, prerelease }: ReleaseContents) => {
  const train = Option.toArray(prerelease);
  const words = followOnOnly ? Array.append(train, 'follow-on only') : train;

  return Array.match(words, {
    onEmpty: Function.constant(''),
    onNonEmpty: (found) => {
      return ` (${Array.join(found, ', ')})`;
    },
  });
};

/**
 * The opening paragraph of the body.
 */
const introOf = (project: string, { followOnOnly }: ReleaseContents) => {
  if (followOnOnly) {
    return `Merging this pull request releases ${project} with follow-on releases only: no hand-written changeset of ${project} is pending, so it ships nothing but the followed releases its changelog entries link. release-kit rewrites it from the default branch on every run while ${project} has pending changesets or followed releases.`;
  }

  return `Merging this pull request releases ${project}: the versions and changelog entries below. release-kit rewrites it from the default branch on every run while ${project} has pending changesets.`;
};

/**
 * The release pull request of a Project for the releases versioning its changesets made: on `changeset-release/<name>`,
 * titled "chore(release): <name>" (with a prerelease train's tag, and "follow-on only" where it holds nothing else, in
 * parentheses) and the new versions, and described by each release's changelog entry. The title is a Conventional
 * Commits subject, and the message of the branch's commit too.
 */
export const releasePullRequest = (project: string, contents: ReleaseContents, releases: readonly VersionedRelease[]): ReleasePullRequest => {
  const versions = pipe(releases, Array.map(releaseName), Array.join(', '));
  const sections = pipe(releases, Array.map(releaseSection), Array.join('\n\n'));

  return {
    body: `${introOf(project, contents)}\n\n${sections}`,
    branch: releaseBranch(project),
    title: `chore(release): ${project}${qualifiers(contents)}: ${versions}`,
  };
};
