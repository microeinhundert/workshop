import { Array, Option, pipe, String } from 'effect';

import type { Finding } from '#src/features/check/model/check.ts';
import type { Layout, Naming } from '#src/features/config/model/repository-description.ts';
import { expectedNames, startsWithProject } from '#src/features/structure/model/package-names.ts';
import { projectOf } from '#src/features/structure/model/project-folder.ts';
import { isWorkspacePlace, workspacePlaces } from '#src/features/structure/model/workspace-places.ts';
import type { CheckedWorkspace } from '#src/shared/model/workspace.ts';

/**
 * What the workspace checks read: the layout, the naming rule, the projects and the configuration file a fix names.
 */
export interface WorkspaceScope {
  readonly configFile: string;
  readonly layout: Layout;
  readonly naming: Naming;
  readonly projects: readonly string[];
}

/**
 * The workspaces that sit outside the places the layout gives workspaces.
 */
export const misplacedWorkspaces = (scope: WorkspaceScope, workspaces: readonly CheckedWorkspace[]): readonly Finding[] => {
  const places = Array.join(workspacePlaces(scope.layout), ', ');

  return Array.flatMap(workspaces, (workspace) => {
    if (isWorkspacePlace(scope.layout, workspace.folder)) {
      return [];
    }

    return [
      {
        fix: `Move it into one of those places, or add its place to the layout of ${scope.configFile}.`,
        message: `${workspace.folder} (${workspace.name}) sits outside the places a workspace may sit in: ${places}.`,
        subject: workspace.folder,
      },
    ];
  });
};

/**
 * The workspaces whose folder lies inside another workspace's folder.
 */
export const nestedWorkspaces = (workspaces: readonly CheckedWorkspace[]): readonly Finding[] => {
  return Array.flatMap(workspaces, (inner) => {
    return Array.flatMap(workspaces, (outer) => {
      if (!pipe(inner.folder, String.startsWith(`${outer.folder}/`))) {
        return [];
      }

      return [
        {
          fix: `Move it out of ${outer.folder}, since the task runner does not support a package inside another.`,
          message: `${inner.folder} (${inner.name}) lies inside the workspace ${outer.folder} (${outer.name}).`,
          subject: inner.folder,
        },
      ];
    });
  });
};

/**
 * Whether a workspace in one of the places has a name that follows it: one of its expected names, and for a shared
 * package not one that a project's package takes.
 */
const isWellNamed = (scope: WorkspaceScope, workspace: CheckedWorkspace): boolean => {
  if (!Array.contains(expectedNames(scope.naming, scope.layout, workspace.folder), workspace.name)) {
    return false;
  }

  return Option.isSome(projectOf(scope.layout, workspace.folder)) || !startsWithProject(scope.naming, workspace.name, scope.projects);
};

/**
 * The workspaces in one of the places whose name does not follow the naming rule, and the shared ones whose name a
 * project's package takes.
 */
export const misnamedWorkspaces = (scope: WorkspaceScope, workspaces: readonly CheckedWorkspace[]): readonly Finding[] => {
  return Array.flatMap(workspaces, (workspace) => {
    if (!isWorkspacePlace(scope.layout, workspace.folder) || isWellNamed(scope, workspace)) {
      return [];
    }

    const expected = Array.join(expectedNames(scope.naming, scope.layout, workspace.folder), ' or ');

    return [
      {
        fix: `Name it ${expected}, as the naming of ${scope.configFile} says; a shared package's name never starts with a project's name.`,
        message: `${workspace.folder} is named ${workspace.name}.`,
        subject: workspace.folder,
      },
    ];
  });
};
