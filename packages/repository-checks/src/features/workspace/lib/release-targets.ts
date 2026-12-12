import type { CheckContext } from '@microeinhundert/workspace-checks';
import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Option, pipe, Predicate, Result, String, Tuple } from 'effect';

/**
 * The `workspace` field of a release target as a `release.config.ts` writes it, the package name in either quote:
 * `workspace: '@microeinhundert/release-kit'`.
 */
const TARGET_WORKSPACE = /\bworkspace:\s*(['"])([^'"]+)\1/gu;

/**
 * The name of a project's release configuration, in any folder of the project.
 */
const RELEASE_CONFIG = 'release.config.ts';

/**
 * A tracked file with its text, as the check context lists it.
 */
type TrackedFile = CheckContext['files'][number];

/**
 * A project package that is not private and that no release target of its project ships.
 */
export interface UnshippedPackage {
  /**
   * The workspace's folder relative to the repository root (`projects/kit/packages/kit`).
   */
  readonly folder: string;
  /**
   * The package name.
   */
  readonly name: string;
  /**
   * The project whose folder holds the workspace.
   */
  readonly project: string;
}

/**
 * The packages the targets of a `release.config.ts` ship: the `workspace` of each target, in the order written.
 */
export const targetWorkspaces = (config: string): readonly string[] => {
  return pipe(
    config,
    String.matchAll(TARGET_WORKSPACE),
    Array.fromIterable,
    Array.filterMap((match) => {
      const workspace = match[2];

      if (Predicate.isUndefined(workspace)) {
        return Result.failVoid;
      }

      return Result.succeed(workspace);
    }),
  );
};

/**
 * The project whose folder holds a path relative to the repository root: the folder directly below the projects folder
 * (`projects/`, with its trailing slash) that the path lies inside.
 */
const projectOf = (prefix: string, path: string): Option.Option<string> => {
  if (!pipe(path, String.startsWith(prefix))) {
    return Option.none();
  }

  return pipe(path, String.slice(prefix.length), String.split('/'), Array.headNonEmpty, Option.liftPredicate(String.isNonEmpty));
};

/**
 * Whether a tracked file is a release configuration, the `release.config.ts` of any folder.
 */
const isReleaseConfig = (file: TrackedFile): boolean => {
  return file.path === RELEASE_CONFIG || pipe(file.path, String.endsWith(`/${RELEASE_CONFIG}`));
};

/**
 * The workspaces in a project's folder whose manifest is not `private` and that no target of a `release.config.ts` in
 * the same project's folder names, sorted by folder as the workspaces are. A package that is not private counts as
 * published to the boundary checks (ADR 0031), so one that no release ships opens the boundary without a release.
 * `projectsFolder` is the layout's folder of the projects, relative to the root.
 */
export const unshippedPackages = (projectsFolder: string, workspaces: readonly Workspace[], files: CheckContext['files']): readonly UnshippedPackage[] => {
  const prefix = `${pipe(projectsFolder, String.replace(/\/+$/u, ''))}/`;

  const shipped = Array.flatMap(Array.filter(files, isReleaseConfig), (file: TrackedFile) => {
    return Option.match(projectOf(prefix, file.path), {
      onNone: Array.empty<readonly [project: string, workspace: string]>,
      onSome: (project) => {
        return Array.map(targetWorkspaces(file.text), (workspace) => {
          return Tuple.make(project, workspace);
        });
      },
    });
  });

  return Array.filterMap(workspaces, ({ folder, manifest, name }) => {
    const project = projectOf(prefix, folder);

    if (Option.isNone(project) || manifest.private === true || Array.contains(shipped, Tuple.make(project.value, name))) {
      return Result.failVoid;
    }

    return Result.succeed({
      folder,
      name,
      project: project.value,
    });
  });
};
