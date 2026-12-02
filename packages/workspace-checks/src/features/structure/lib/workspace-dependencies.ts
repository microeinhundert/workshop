import { Array, Option, pipe } from 'effect';

import { projectOf } from '#src/features/structure/model/project-folder.ts';
import { type Violation, violation } from '#src/features/structure/model/violation.ts';
import type { Workspace } from '#src/shared/model/workspace.ts';

/**
 * The project of the workspace with a package name, if a workspace has that name and sits in a project.
 */
const projectOfPackage = (workspaces: readonly Workspace[], name: string): Option.Option<string> => {
  return pipe(
    Array.findFirst(workspaces, (workspace) => {
      return workspace.name === name;
    }),
    Option.flatMap(({ folder }) => {
      return projectOf(folder);
    }),
  );
};

/**
 * The project packages one workspace depends on, when the workspace is shared.
 */
const projectDependencies = (workspaces: readonly Workspace[], workspace: Workspace): readonly Violation[] => {
  if (Option.isSome(projectOf(workspace.folder))) {
    return [];
  }

  return Array.flatMap(workspace.dependencies, (dependency) => {
    return pipe(
      projectOfPackage(workspaces, dependency),
      Option.map((project) => {
        return violation(
          'dependency',
          `${workspace.folder} -> ${dependency}`,
          `${workspace.folder} (${workspace.name}) is shared and depends on ${dependency} of the project ${project}: a shared package depends on no project, so code both need moves to a shared package`,
        );
      }),
      Option.toArray,
    );
  });
};

/**
 * The dependencies that run the wrong way: one violation per shared workspace and project package it depends on. A
 * project reaches another project only through a dependency its manifest declares, which `declared-dependencies` of the
 * lint preset enforces for every import.
 */
export const dependencyViolations = (workspaces: readonly Workspace[]): readonly Violation[] => {
  return Array.flatMap(workspaces, (workspace) => {
    return projectDependencies(workspaces, workspace);
  });
};
