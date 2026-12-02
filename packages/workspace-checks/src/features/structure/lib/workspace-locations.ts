import { Array, Option, pipe, String } from 'effect';

import { projectOf } from '#src/features/structure/model/project-folder.ts';
import { type Violation, violation } from '#src/features/structure/model/violation.ts';
import type { Workspace } from '#src/shared/model/workspace.ts';

/**
 * The npm scope every workspace is named under.
 */
export const SCOPE = '@microeinhundert/';

/**
 * The folders a workspace may sit in: a shared app or package, or an app or package of one project.
 */
const ALLOWED_LOCATION = /^(?:(?:apps|packages)|projects\/[^/]+\/(?:apps|packages))\/[^/]+$/u;

/**
 * The names a workspace in a folder may have: `<scope><name>` for a shared one, `<scope><project>` or
 * `<scope><project>-<name>` for one of a project, where `<name>` is the folder's own name.
 */
export const expectedNames = (folder: string): readonly string[] => {
  const name = pipe(folder, String.split('/'), Array.lastNonEmpty);

  return Option.match(projectOf(folder), {
    onNone: () => {
      return [String.concat(SCOPE, name)];
    },
    onSome: (project) => {
      return [String.concat(SCOPE, project), `${SCOPE}${project}-${name}`];
    },
  });
};

/**
 * Whether a workspace sits in one of the workspace folders.
 */
const isAllowedLocation = ({ folder }: Workspace): boolean => {
  return ALLOWED_LOCATION.test(folder);
};

/**
 * The workspaces that sit outside the allowed folders.
 */
const misplaced = (workspaces: readonly Workspace[]): readonly Violation[] => {
  return Array.flatMap(workspaces, (workspace) => {
    if (isAllowedLocation(workspace)) {
      return [];
    }

    return [
      violation(
        'location',
        workspace.folder,
        `${workspace.folder} (${workspace.name}) sits outside the workspace folders: a shared workspace sits in apps/<name> or packages/<name>, a project's in projects/<project>/apps/<name> or projects/<project>/packages/<name>`,
      ),
    ];
  });
};

/**
 * The workspaces whose folder lies inside another workspace's folder.
 */
const nested = (workspaces: readonly Workspace[]): readonly Violation[] => {
  return Array.flatMap(workspaces, (inner) => {
    return Array.flatMap(workspaces, (outer) => {
      if (!pipe(inner.folder, String.startsWith(`${outer.folder}/`))) {
        return [];
      }

      return [violation('nesting', inner.folder, `${inner.folder} (${inner.name}) lies inside the workspace ${outer.folder} (${outer.name}): the task runner does not support a package inside another`)];
    });
  });
};

/**
 * Whether a shared package's name starts with a project's name.
 */
const startsWithProject = (name: string, projects: readonly string[]): boolean => {
  return Array.some(projects, (project) => {
    return name === String.concat(SCOPE, project) || pipe(name, String.startsWith(`${SCOPE}${project}-`));
  });
};

/**
 * Whether a workspace in an allowed folder has a name that follows it: one of its expected names, and for a shared
 * package not one that starts with a project's name.
 */
const isWellNamed = (workspace: Workspace, projects: readonly string[]): boolean => {
  if (!Array.contains(expectedNames(workspace.folder), workspace.name)) {
    return false;
  }

  if (Option.isSome(projectOf(workspace.folder))) {
    return true;
  }

  return !startsWithProject(workspace.name, projects);
};

/**
 * The workspaces whose name does not match their folder, and the shared ones whose name starts with a project's.
 */
const misnamed = (workspaces: readonly Workspace[], projects: readonly string[]): readonly Violation[] => {
  return Array.flatMap(workspaces, (workspace) => {
    if (!isAllowedLocation(workspace) || isWellNamed(workspace, projects)) {
      return [];
    }

    const expected = Array.join(expectedNames(workspace.folder), ' or ');

    return [violation('name', workspace.folder, `${workspace.folder} is named ${workspace.name}: a workspace there is named ${expected}, and a shared package's name never starts with a project's name`)];
  });
};

/**
 * Where each workspace sits and what it is called: one violation per workspace outside the workspace folders, per
 * workspace inside another, and per workspace whose name does not follow its folder.
 */
export const locationViolations = (workspaces: readonly Workspace[], projects: readonly string[]): readonly Violation[] => {
  return [...misplaced(workspaces), ...nested(workspaces), ...misnamed(workspaces, projects)];
};
