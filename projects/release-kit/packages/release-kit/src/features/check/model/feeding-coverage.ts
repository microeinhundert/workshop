import { Array, Function, Glob, Option, pipe, String } from 'effect';

import type { Target } from '#src/features/config/model/release-config.ts';
import type { Workspace } from '#src/features/workspaces/model/package-manifest.ts';
import { feedingWorkspaces, owningWorkspace } from '#src/features/workspaces/model/workspace-graph.ts';
import type { PendingChangeset } from '#src/shared/model/changeset.ts';

/**
 * A target as the feeding-workspace check sees it.
 */
export interface CheckedTarget {
  /**
   * The workspaces whose changes reach its artifact (`feedingWorkspaces`).
   */
  readonly feeding: readonly Workspace[];
  /**
   * The package names of other Projects' targets it follows, whose changesets cover it too.
   */
  readonly follows: readonly string[];
  /**
   * Its `ignore` globs, matched against a changed file's path relative to the feeding workspace's folder.
   */
  readonly ignore: readonly string[];
  /**
   * The name of its Project.
   */
  readonly project: string;
  /**
   * The package name of its workspace.
   */
  readonly workspace: string;
}

/**
 * What changed, as the check judges it.
 */
export interface FeedingChanges {
  /**
   * The changed files, relative to the repository root, without what versioning wrote.
   */
  readonly changed: readonly string[];
  /**
   * The pending changesets.
   */
  readonly pending: readonly PendingChangeset[];
  /**
   * The files the pending empty changesets were added with, which they say release nothing.
   */
  readonly releasingNothing: readonly string[];
  /**
   * Every workspace of the repository, which tells the workspace each changed file belongs to.
   */
  readonly workspaces: readonly Workspace[];
}

/**
 * A target whose feeding workspaces changed with no changeset covering it, with the changed files that feed it.
 */
export interface UncoveredTarget {
  readonly files: readonly string[];
  readonly project: string;
  readonly workspace: string;
}

/**
 * A target of the given Project as the feeding-workspace check sees it, its feeding workspaces read from the
 * repository's workspaces.
 */
export const checkedTarget = (project: string, workspaces: readonly Workspace[]) => {
  return (target: Target): CheckedTarget => {
    return {
      feeding: feedingWorkspaces(workspaces, target),
      follows: target.follows ?? [],
      ignore: target.ignore ?? [],
      project,
      workspace: target.workspace,
    };
  };
};

/**
 * How many changed files a message names before it counts the rest.
 */
const NAMED_FILES = 5;

/**
 * Whether a pending changeset names a target: its workspace or a target it follows (a followed target's changeset
 * starts a follow-on release of it).
 */
const names = (target: CheckedTarget) => {
  return (changeset: PendingChangeset) => {
    return Array.some(changeset.releases, (release) => {
      return release.name === target.workspace || Array.contains(target.follows, release.name);
    });
  };
};

/**
 * The path of a file relative to the folder of a workspace that holds it.
 */
const relativeTo = (workspace: Workspace, file: string) => {
  if (workspace.folder !== '.') {
    return pipe(file, String.slice(workspace.folder.length + 1));
  }

  return file;
};

/**
 * Whether a changed file feeds a target: it lies in one of its feeding workspaces (the one holding it most deeply) and
 * no `ignore` glob matches its path relative to that workspace's folder.
 */
const feeds = (target: CheckedTarget, workspaces: readonly Workspace[]) => {
  const ignored = Array.map(target.ignore, (glob) => {
    return Glob.make(glob, {
      dot: true,
    });
  });

  const feeding = Array.map(target.feeding, (workspace) => {
    return workspace.name;
  });

  return (file: string) => {
    return Option.exists(owningWorkspace(workspaces, file), (owner) => {
      if (!Array.contains(feeding, owner.name)) {
        return false;
      }

      return !Array.some(ignored, (glob) => {
        return Glob.match(glob, relativeTo(owner, file));
      });
    });
  };
};

/**
 * The targets whose feeding workspaces the changed files touch with no pending changeset covering them, each with the
 * files that feed it, in the order given. A changeset naming the target covers it, and so does an empty changeset
 * added with a file that feeds it; an empty changeset covers no target its own changes do not reach.
 */
export const uncoveredTargets = (targets: readonly CheckedTarget[], changes: FeedingChanges): readonly UncoveredTarget[] => {
  return Array.flatMap(targets, (target) => {
    const fed = feeds(target, changes.workspaces);

    if (Array.some(changes.pending, names(target)) || Array.some(changes.releasingNothing, fed)) {
      return [];
    }

    return Array.match(Array.filter(changes.changed, fed), {
      onEmpty: Function.constant([]),
      onNonEmpty: (files) => {
        return [
          {
            files,
            project: target.project,
            workspace: target.workspace,
          },
        ];
      },
    });
  });
};

/**
 * The first changed files of an uncovered target, and how many more there are.
 */
const fileList = (target: UncoveredTarget) => {
  const named = Array.join(Array.take(target.files, NAMED_FILES), ', ');
  const more = target.files.length - NAMED_FILES;

  if (more <= 0) {
    return named;
  }

  return `${named} and ${more} more`;
};

/**
 * The pull request check's problem with an uncovered target, naming it, its Project and the files that feed it.
 */
export const uncoveredProblem = (target: UncoveredTarget) => {
  return `\`${target.workspace}\` of the Project \`${target.project}\` changed with no changeset covering it (${fileList(target)}): add a changeset naming \`${target.workspace}\` (\`npx changeset\`), or an empty one (\`npx changeset add --empty\`) when the change should release nothing`;
};

/**
 * The plan's notice of a target whose feeding workspaces changed since its last release, the tag given, with no pending
 * changeset covering it.
 */
export const uncoveredNotice = (target: UncoveredTarget, since: string) => {
  return `\`${target.workspace}\` of the Project \`${target.project}\` changed since ${since} with no pending changeset covering it (${fileList(target)}): add a changeset naming it, or an empty one if the change should release nothing`;
};
