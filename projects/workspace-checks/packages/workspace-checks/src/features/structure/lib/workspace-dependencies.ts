import { Array, Option, pipe } from 'effect';

import type { Finding } from '#src/features/check/model/check.ts';
import type { Layout } from '#src/features/config/model/repository-description.ts';
import { projectOf } from '#src/features/structure/model/project-folder.ts';
import type { CheckedWorkspace } from '#src/shared/model/workspace.ts';

/**
 * The project of the private workspace with a package name, if a workspace has that name, sits in a project and is
 * kept from publishing.
 */
const projectOfPrivatePackage = (layout: Layout, workspaces: readonly CheckedWorkspace[], name: string): Option.Option<string> => {
  return pipe(
    Array.findFirst(workspaces, (workspace) => {
      return workspace.name === name && workspace.private;
    }),
    Option.flatMap(({ folder }) => {
      return projectOf(layout, folder);
    }),
  );
};

/**
 * The private project packages one workspace depends on, when the workspace is shared.
 */
const projectDependencies = (layout: Layout, workspaces: readonly CheckedWorkspace[], workspace: CheckedWorkspace): readonly Finding[] => {
  if (Option.isSome(projectOf(layout, workspace.folder))) {
    return [];
  }

  return Array.flatMap(workspace.dependencies, (dependency) => {
    return pipe(
      projectOfPrivatePackage(layout, workspaces, dependency.name),
      Option.map((project): Finding => {
        return {
          fix: `Remove ${dependency.name} from its ${Array.join(dependency.fields, ' and ')}: a shared package depends on a project's package only once it is published, so move the code both need to a shared package.`,
          message: `${workspace.folder} (${workspace.name}) is shared and lists ${dependency.name}, a private package of the project ${project}, in its ${Array.join(dependency.fields, ' and ')}.`,
          subject: `${workspace.folder} -> ${dependency.name}`,
        };
      }),
      Option.toArray,
    );
  });
};

/**
 * The dependencies that run the wrong way: one finding per shared workspace and private project package it depends on,
 * naming the dependency fields that list it. A shared workspace may depend on a project's published package, as on any
 * npm package. A project reaches another project only through a dependency its manifest declares, which a lint rule
 * can enforce for every import.
 */
export const dependencyViolations = (layout: Layout, workspaces: readonly CheckedWorkspace[]): readonly Finding[] => {
  return Array.flatMap(workspaces, (workspace) => {
    return projectDependencies(layout, workspaces, workspace);
  });
};
