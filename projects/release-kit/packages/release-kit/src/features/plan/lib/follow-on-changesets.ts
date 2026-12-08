import { Array, Effect, Option } from 'effect';

import { releaseTagPattern } from '#src/features/check/model/release-tag-pattern.ts';
import type { ReleaseConfig, Target } from '#src/features/config/model/release-config.ts';
import { type FollowedRelease, followOnChangeset, isFollowable, tagVersion } from '#src/features/plan/model/follow-on.ts';
import { releaseTag } from '#src/features/plan/model/release-tag.ts';
import type { TargetWorkspace } from '#src/features/workspaces/lib/target-workspaces.ts';
import { currentRepository } from '#src/shared/api/current-repository.ts';
import { Git } from '#src/shared/api/git.ts';
import { GitHub } from '#src/shared/api/github.ts';

/**
 * The release a tag of a followed target makes, where it starts a follow-on: the tag names a version of the target and
 * one of its GitHub Releases is published, no prerelease, at a stable version ({@link isFollowable}).
 */
const followedRelease = (followed: Target) => {
  return Effect.fnUntraced(function* (tag: string) {
    const version = tagVersion(followed, tag);

    if (Option.isNone(version)) {
      return Option.none<FollowedRelease>();
    }

    const gitHub = yield* GitHub;
    const releases = yield* gitHub.releases(tag);

    const final = Array.some(releases, (release) => {
      return isFollowable(release, version.value);
    });

    if (!final) {
      return Option.none<FollowedRelease>();
    }

    return Option.some<FollowedRelease>({
      tag,
      version: version.value,
      workspace: followed.workspace,
    });
  });
};

/**
 * The releases of a followed target that start a follow-on of a follower last released at the given tag: those the
 * checked-out commit reaches and that tag does not, oldest first.
 */
const releasesSince = (since: string) => {
  return Effect.fnUntraced(function* (followed: Target) {
    const git = yield* Git;
    const tags = yield* git.tagsSince(releaseTagPattern(followed), since);

    const found = yield* Effect.forEach(tags, followedRelease(followed), {
      concurrency: 1,
    });

    return Array.getSomes(found);
  });
};

/**
 * The targets of other Projects a target follows, in the order of its `follows`.
 */
const followedTargets = (target: Target, others: readonly ReleaseConfig[]) => {
  const targets = Array.flatMap(others, (other) => {
    return other.targets;
  });

  return Array.flatMap(target.follows ?? [], (name) => {
    return Array.filter(targets, (candidate) => {
      return candidate.workspace === name;
    });
  });
};

/**
 * The tag of a target's current version, the one its manifest has, where the repository has it; none for a version
 * never released or one whose release is still in flight.
 */
const currentReleaseTag = Effect.fnUntraced(function* ({ target, workspace }: TargetWorkspace) {
  const version = Option.fromUndefinedOr(workspace.manifest.version);

  if (Option.isNone(version)) {
    return Option.none<string>();
  }

  const gitHub = yield* GitHub;
  const tag = releaseTag(target, version.value);
  const found = yield* gitHub.tag(tag);

  return Option.as(found, tag);
});

/**
 * The follow-on changesets of one target: none where it follows nothing, or where the tag of its current version is
 * missing (never released, or its release still in flight, which the next run follows up from once tagged).
 */
const targetFollowOns = (repository: string, others: readonly ReleaseConfig[]) => {
  return Effect.fnUntraced(function* (follower: TargetWorkspace) {
    const { target } = follower;
    const followed = followedTargets(target, others);

    if (!Array.isReadonlyArrayNonEmpty(followed)) {
      return [];
    }

    const lastTag = yield* currentReleaseTag(follower);

    if (Option.isNone(lastTag)) {
      return [];
    }

    const releases = yield* Effect.forEach(followed, releasesSince(lastTag.value), {
      concurrency: 1,
    });

    return Array.map(Array.flatten(releases), (release) => {
      return followOnChangeset(repository, target.workspace, release);
    });
  });
};

/**
 * The follow-on changesets of a Project, derived on every run and kept in memory, never written to `.changeset/`: one
 * patch changeset per release of a followed target (another Project's, named in a target's `follows`) that the
 * checked-out commit reaches and the follower's last release tag does not, and whose GitHub Release is published and no
 * prerelease. Several make one follow-on release of the follower, one changelog line each, linking the release.
 */
export const followOnChangesets = Effect.fn('followOnChangesets')(function* (targets: readonly TargetWorkspace[], others: readonly ReleaseConfig[]) {
  const repository = yield* currentRepository;

  const found = yield* Effect.forEach(targets, targetFollowOns(repository, others), {
    concurrency: 1,
  });

  return Array.flatten(found);
});
