import { Array, Option, Predicate, Result } from 'effect';

import { AttachRefused } from '#src/features/attach/model/attach-failures.ts';
import type { ObservedFile, ObservedFilesVersion } from '#src/features/observe/model/observed-state.ts';
import { RERUN_LIMIT } from '#src/features/plan/model/rerun-limit.ts';
import { carriesAsset, type GitHubRelease } from '#src/shared/model/github-records.ts';

/**
 * The refusal of a version whose state on GitHub takes no file, none where it
 * may have a GitHub Release to look at: it was given up, or no run tagged it.
 */
const closedVersion = (label: string, { rejected, tag }: ObservedFilesVersion) => {
  if (rejected) {
    return Option.some(
      AttachRefused.make({
        fix: 'Release a new version, and attach the files to that one.',
        message: `${label} was rejected, so it is never published and takes no files.`,
      }),
    );
  }

  if (Option.isNone(tag.commit)) {
    return Option.some(
      AttachRefused.make({
        fix: 'Wait for the run that releases it, or run the release workflow by hand on the default branch; once the tag is there, run the command again.',
        message: `GitHub has no tag ${tag.name}, so ${label} is not released yet and has no draft to attach to.`,
      }),
    );
  }

  return Option.none();
};

/**
 * The one GitHub Release on a version's tag, refused where the token sees none or there are several.
 */
const requireOneRelease = (label: string, { releases, tag }: ObservedFilesVersion): Result.Result<GitHubRelease, AttachRefused> => {
  if (Predicate.isTupleOfAtLeast(releases, 2)) {
    return Result.fail(
      AttachRefused.make({
        fix: `Delete the extra GitHub Releases on ${tag.name}, keeping the draft the release workflow made, then run the command again.`,
        message: `The tag ${tag.name} has ${releases.length} GitHub Releases, but a release has one, so release-kit cannot tell which one takes the files.`,
      }),
    );
  }

  return Result.fromOption(Array.head(releases), () => {
    return AttachRefused.make({
      fix: `Use the token of an account that may push to the repository, since GitHub shows drafts to nobody else. Where the draft was deleted, rerun the run that tagged ${tag.name}, which drafts it again. ${RERUN_LIMIT} Then run the command again.`,
      message: `The token sees no GitHub Release on ${tag.name}, draft or published, so there is nothing to attach the files of ${label} to.`,
    });
  });
};

/**
 * The GitHub Release that takes the named files of a version: its draft, or the published one
 * where it carries them all, so that a repeated command finds its work done. Refused is a
 * version that was rejected or never tagged, one without a GitHub Release or with several, and
 * a published one that lacks a named file, since a published GitHub Release never changes.
 */
export const requireAttachable = (workspace: string, observed: ObservedFilesVersion, names: readonly string[]): Result.Result<GitHubRelease, AttachRefused> => {
  const label = `${workspace} ${observed.version}`;
  const closed = closedVersion(label, observed);

  if (Option.isSome(closed)) {
    return Result.fail(closed.value);
  }

  return Result.flatMap(requireOneRelease(label, observed), (release) => {
    const lacking = Array.filter(names, (name) => {
      return !carriesAsset(release, name);
    });

    if (release.draft || Array.isReadonlyArrayEmpty(lacking)) {
      return Result.succeed(release);
    }

    return Result.fail(
      AttachRefused.make({
        fix: 'Release a new version, and attach the files before it is published.',
        message: `The GitHub Release on ${release.tag} was published without ${Array.join(lacking, ', ')}, and nothing is attached to a published GitHub Release.`,
      }),
    );
  });
};

/**
 * The names of a version's files a person attaches: those `--file` chose, or all of them where it chose none, in the
 * order the version has them. Refused is a version without such a file, and a chosen name that is none of them.
 */
export const requireChosen = (label: string, files: readonly ObservedFile[], chosen: readonly string[]): Result.Result<readonly string[], AttachRefused> => {
  const names = Array.filterMap(files, ({ builder, name }) => {
    if (builder !== 'person') {
      return Result.failVoid;
    }

    return Result.succeed(name);
  });

  if (Array.isReadonlyArrayEmpty(names)) {
    return Result.fail(
      AttachRefused.make({
        fix: `Leave the files to the release workflow: where one is missing, rerun its run. ${RERUN_LIMIT}`,
        message: `${label} has no file a person attaches; the release workflow builds and attaches them all.`,
      }),
    );
  }

  const others = Array.difference(chosen, names);

  if (Array.isReadonlyArrayNonEmpty(others)) {
    return Result.fail(
      AttachRefused.make({
        fix: `Name one of ${Array.join(names, ', ')} with \`--file\`, or leave \`--file\` out to attach every one that is missing.`,
        message: `${label} has no file named ${Array.join(others, ', ')} that a person attaches.`,
      }),
    );
  }

  if (Array.isReadonlyArrayEmpty(chosen)) {
    return Result.succeed(names);
  }

  return Result.succeed(Array.intersection(names, chosen));
};
