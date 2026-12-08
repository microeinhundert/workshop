import { Array, Function, Option, pipe, String } from 'effect';

import type { ReleaseConfig, Target } from '#src/features/config/model/release-config.ts';
import { preTagOf } from '#src/features/plan/model/prerelease-train.ts';
import type { Workspace } from '#src/features/workspaces/model/package-manifest.ts';
import { feedingWorkspaces } from '#src/features/workspaces/model/workspace-graph.ts';
import type { PendingChangeset } from '#src/shared/model/changeset.ts';

/**
 * The placeholder of a tag template that stands for the version.
 */
const VERSION_PLACEHOLDER = '{version}';

/**
 * The targets of the given Projects.
 */
const targetsOf = (projects: readonly ReleaseConfig[]): readonly Target[] => {
  return Array.flatMap(projects, (project) => {
    return project.targets;
  });
};

/**
 * Whether one of the targets ships the workspace of the given package name.
 */
const ships = (targets: readonly Target[], name: string) => {
  return Array.some(targets, (target) => {
    return target.workspace === name;
  });
};

/**
 * The repository a Project's `follows` entries are checked against: the Project, the repository's other Projects and
 * its workspaces.
 */
interface FollowingRepository {
  readonly others: readonly ReleaseConfig[];
  readonly project: ReleaseConfig;
  readonly workspaces: readonly Workspace[];
}

/**
 * The problems of one `follows` entry of a target of the given Project.
 */
const entryProblems = ({ others, project, workspaces }: FollowingRepository, target: Target) => {
  return (followed: string): readonly string[] => {
    const label = `\`${target.workspace}\` follows \`${followed}\``;

    if (ships(project.targets, followed)) {
      return [`${label}, a target of its own Project \`${project.name}\`: the targets of one Project release together; remove it from \`follows\``];
    }

    if (!ships(targetsOf(others), followed)) {
      return [`${label}, which no other Project's targets ship: name a target of another Project, or remove it from \`follows\``];
    }

    const fed = Array.some(feedingWorkspaces(workspaces, target), (workspace) => {
      return workspace.name === followed;
    });

    if (fed) {
      return [];
    }

    return [`${label}, which does not feed it: make \`${target.workspace}\` ship with \`${followed}\` (a \`dependencies\` entry), or remove it from \`follows\``];
  };
};

/**
 * The problems of a Project's `follows` entries, one message each: an entry must name a target of another Project of
 * the repository that feeds the follower (one of its feeding workspaces), so that the list cannot rot.
 */
export const followsProblems = (project: ReleaseConfig, others: readonly ReleaseConfig[], workspaces: readonly Workspace[]): readonly string[] => {
  return Array.flatMap(project.targets, (target) => {
    return Array.flatMap(
      target.follows ?? [],
      entryProblems(
        {
          others,
          project,
          workspaces,
        },
        target,
      ),
    );
  });
};

/**
 * What tells whether a GitHub Release is final: whether it is a draft and whether GitHub marks it a prerelease.
 */
export interface ReleaseFlags {
  readonly draft: boolean;
  readonly prerelease: boolean;
}

/**
 * Whether a followed release starts a follow-on: its GitHub Release is published (a release awaiting approval stays a
 * draft, a rejected one loses it) and is no prerelease, and its version is stable (a snapshot's or a prerelease's
 * version has a pre tag).
 */
export const isFollowable = (release: ReleaseFlags, version: string) => {
  if (release.draft || release.prerelease) {
    return false;
  }

  return Option.isNone(preTagOf(version));
};

/**
 * The version a release tag of a target names, by its `tag` template (Changesets' `<package name>@<version>` when
 * absent); none for a tag the template does not make.
 */
export const tagVersion = (target: Target, tag: string): Option.Option<string> => {
  const template = target.tag ?? `${target.workspace}@${VERSION_PLACEHOLDER}`;
  const parts = String.split(template, VERSION_PLACEHOLDER);
  const prefix = Option.getOrElse(Array.get(parts, 0), Function.constant(''));
  const suffix = Option.getOrElse(Array.get(parts, 1), Function.constant(''));

  if (!pipe(tag, String.startsWith(prefix))) {
    return Option.none();
  }

  if (!pipe(tag, String.endsWith(suffix))) {
    return Option.none();
  }

  return pipe(tag, String.slice(prefix.length, tag.length - suffix.length), Option.liftPredicate(String.isNonEmpty));
};

/**
 * A release of a followed target: its workspace's package name, its version and its tag.
 */
export interface FollowedRelease {
  readonly tag: string;
  readonly version: string;
  readonly workspace: string;
}

/**
 * The in-memory patch changeset a followed release adds for a follower, never written to `.changeset/`: its one
 * changelog line links the followed release's GitHub Release in the given repository (`owner/name`).
 */
export const followOnChangeset = (repository: string, follower: string, followed: FollowedRelease): PendingChangeset => {
  return {
    id: `follow-on/${follower}/${followed.tag}`,
    releases: [
      {
        name: follower,
        type: 'patch',
      },
    ],
    summary: `Follows [\`${followed.workspace}\` ${followed.version}](https://github.com/${repository}/releases/tag/${encodeURIComponent(followed.tag)}).`,
  };
};

/**
 * A target following another Project's target: its workspace's package name and its Project's name.
 */
export interface Follower {
  readonly project: string;
  readonly workspace: string;
}

/**
 * The targets of the given Projects that follow the workspace of the given package name.
 */
export const followers = (projects: readonly ReleaseConfig[], workspace: string): readonly Follower[] => {
  return Array.flatMap(projects, (project) => {
    return Array.flatMap(project.targets, (target): readonly Follower[] => {
      if (!Array.contains(target.follows ?? [], workspace)) {
        return [];
      }

      return [
        {
          project: project.name,
          workspace: target.workspace,
        },
      ];
    });
  });
};
