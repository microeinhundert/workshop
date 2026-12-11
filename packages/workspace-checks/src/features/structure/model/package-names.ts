import { Array, Function, Option, pipe, String } from 'effect';

import type { Layout, Naming } from '#src/features/config/model/repository-description.ts';
import { projectOf } from '#src/features/structure/model/project-folder.ts';

/**
 * The naming rule of a repository that gives none: no scope, and a project's package named after the project and its
 * folder.
 */
const UNSCOPED: Naming = {
  projectPackage: '{scope}{project}-{name}',
  scope: '',
};

/**
 * The placeholder of a project package's name pattern that stands for the package's own name, its folder's.
 */
const NAME_PLACEHOLDER = '{name}';

/**
 * The naming rule a configuration gives, or the unscoped one where it gives none.
 */
export const namingOf = (naming: Naming | undefined): Naming => {
  return naming ?? UNSCOPED;
};

/**
 * What a project's package name holds around its own name: the text before `{name}` and the text after it, the scope
 * and the project filled in.
 */
interface ProjectPackageFrame {
  readonly after: string;
  readonly before: string;
}

/**
 * The text around a project's package's own name, as the naming rule gives it for the project.
 */
const projectPackageFrame = (naming: Naming, project: string): ProjectPackageFrame => {
  const filled = pipe(naming.projectPackage, String.replaceAll('{scope}', naming.scope), String.replaceAll('{project}', project));

  return pipe(
    filled,
    String.indexOf(NAME_PLACEHOLDER),
    Option.match({
      onNone: (): ProjectPackageFrame => {
        return {
          after: '',
          before: filled,
        };
      },
      onSome: (start): ProjectPackageFrame => {
        return {
          after: pipe(filled, String.slice(start + NAME_PLACEHOLDER.length)),
          before: pipe(filled, String.slice(0, start)),
        };
      },
    }),
  );
};

/**
 * The name of a project's main package: the scope and the project alone.
 */
export const mainPackageName = (naming: Naming, project: string): string => {
  return String.concat(naming.scope, project);
};

/**
 * The names a workspace in a folder may have: the scope and the folder's name for a shared one, the project's main
 * package name or the project package's name pattern for one of a project.
 */
export const expectedNames = (naming: Naming, layout: Layout, folder: string): readonly string[] => {
  const name = pipe(folder, String.split('/'), Array.lastNonEmpty);

  return Option.match(projectOf(layout, folder), {
    onNone: () => {
      return [String.concat(naming.scope, name)];
    },
    onSome: (project) => {
      const frame = projectPackageFrame(naming, project);

      return Array.dedupe([mainPackageName(naming, project), pipe(frame.before, String.concat(name), String.concat(frame.after))]);
    },
  });
};

/**
 * Whether a package name starts as a project's package does before its own name; never for a name pattern that puts
 * nothing before it.
 */
const startsAsProjectPackage = (naming: Naming, name: string, project: string): boolean => {
  const { before } = projectPackageFrame(naming, project);

  return String.isNonEmpty(before) && pipe(name, String.startsWith(before));
};

/**
 * Whether a package name is one a project's package takes: the project's main package name, or one that starts as the
 * name pattern of a project's package does before its own name.
 */
export const startsWithProject = (naming: Naming, name: string, projects: readonly string[]): boolean => {
  return Array.some(projects, (project) => {
    return name === mainPackageName(naming, project) || startsAsProjectPackage(naming, name, project);
  });
};

/**
 * The own name a project's package name holds between the text around it, if it follows the name pattern.
 */
const ownNameIn = (frame: ProjectPackageFrame, name: string): Option.Option<string> => {
  const fits = pipe(name, String.startsWith(frame.before)) && pipe(name, String.endsWith(frame.after));

  if (!fits || name.length <= frame.before.length + frame.after.length) {
    return Option.none();
  }

  return Option.some(pipe(name, String.slice(frame.before.length, name.length - frame.after.length)));
};

/**
 * A workspace as its own name is read from: its folder relative to the root and its package name.
 */
interface NamedWorkspace {
  readonly folder: string;
  readonly name: string;
}

/**
 * The package's own name within the naming rule: the `{name}` of a project's package, the project for its main
 * package, and the name without the scope for any other.
 */
export const ownName = (naming: Naming, layout: Layout, workspace: NamedWorkspace): string => {
  const { name } = workspace;
  const unscoped = pipe(name, String.startsWith(naming.scope)) ? pipe(name, String.slice(naming.scope.length)) : name;

  return pipe(
    projectOf(layout, workspace.folder),
    Option.flatMap((project) => {
      if (name === mainPackageName(naming, project)) {
        return Option.some(project);
      }

      return ownNameIn(projectPackageFrame(naming, project), name);
    }),
    Option.getOrElse(Function.constant(unscoped)),
  );
};
