import { Array, Function, Option, pipe, String } from 'effect';

import { SCOPE } from '#src/features/structure/lib/workspace-locations.ts';
import { projectOf } from '#src/features/structure/model/project-folder.ts';
import { type Violation, violation } from '#src/features/structure/model/violation.ts';
import { PACKAGE_SUBPATH, type PackageExport } from '#src/shared/model/package-exports.ts';
import type { Workspace } from '#src/shared/model/workspace.ts';

/**
 * The condition whose entry module carries its own suffix beside the module of the other conditions.
 */
const BROWSER_CONDITION = 'browser';

/**
 * The folder a package's build writes its output to: a module there is named by the build after its entry, and the
 * build's configuration names the source module.
 */
const BUILD_FOLDER = 'dist/';

/**
 * The prefix of a relative path in a manifest.
 */
const RELATIVE_PREFIX = './';

/**
 * The extension of a file name, a declaration's `.d` included (`.ts`, `.d.ts`, `.json`).
 */
const EXTENSION = /(?:\.d)?\.[^./]+$/u;

/**
 * The rule every message states after the name the module should have.
 */
const RULE = `the package itself takes the package's name without its scope and project, a subpath its own path with "/" as "-", the "browser" condition adds "-browser", and a subpath that names a file takes that file's name`;

/**
 * A path of a manifest without its leading `./`.
 */
const withoutRelativePrefix = (manifestPath: string): string => {
  if (!pipe(manifestPath, String.startsWith(RELATIVE_PREFIX))) {
    return manifestPath;
  }

  return pipe(manifestPath, String.slice(RELATIVE_PREFIX.length));
};

/**
 * The last segment of a path.
 */
const fileName = (manifestPath: string): string => {
  return pipe(manifestPath, String.split('/'), Array.lastNonEmpty);
};

/**
 * The extension of a file name, or none.
 */
const extensionOf = (name: string): string => {
  return pipe(
    name,
    String.match(EXTENSION),
    Option.match({
      onNone: Function.constant(''),
      onSome: ([extension]) => {
        return extension;
      },
    }),
  );
};

/**
 * Whether an export is a pattern (`./*`), which maps many modules.
 */
const isPattern = ({ subpath, target }: PackageExport): boolean => {
  return pipe(subpath, String.includes('*')) || pipe(target, String.includes('*'));
};

/**
 * Whether an export points at a build's output, which takes its name from the build.
 */
const isBuildOutput = ({ target }: PackageExport): boolean => {
  return pipe(withoutRelativePrefix(target), String.startsWith(BUILD_FOLDER));
};

/**
 * The package's short name: its name without the scope and, in a project, without the project's prefix; a project's
 * main package (`@microeinhundert/<project>`) is the project's name.
 */
const shortName = ({ folder, name }: Workspace): string => {
  const unscoped = pipe(name, String.startsWith(SCOPE)) ? pipe(name, String.slice(SCOPE.length)) : name;

  return pipe(
    projectOf(folder),
    Option.filter((project) => {
      return pipe(unscoped, String.startsWith(`${project}-`));
    }),
    Option.match({
      onNone: Function.constant(unscoped),
      onSome: (project) => {
        return pipe(unscoped, String.slice(project.length + 1));
      },
    }),
  );
};

/**
 * Whether a subpath names a file rather than a module: its last segment has an extension (`./base.json`,
 * `./rule-kit/node-types.ts`).
 */
const namesFile = (subpath: string): boolean => {
  return subpath !== PACKAGE_SUBPATH && String.isNonEmpty(extensionOf(fileName(subpath)));
};

/**
 * The file name an export's module should have: the file a subpath names, or else the package's short name for the
 * package itself and the subpath with `/` as `-` for a subpath, `-browser` added under the `browser` condition, with
 * the extension of the module it points at.
 */
const expectedFileName = (workspace: Workspace, { conditions, subpath, target }: PackageExport): string => {
  if (namesFile(subpath)) {
    return fileName(subpath);
  }

  const exported = subpath === PACKAGE_SUBPATH ? shortName(workspace) : pipe(withoutRelativePrefix(subpath), String.replaceAll('/', '-'));
  const suffix = Array.contains(conditions, BROWSER_CONDITION) ? `-${BROWSER_CONDITION}` : '';

  return pipe(exported, String.concat(suffix), String.concat(extensionOf(fileName(target))));
};

/**
 * The exports of one workspace whose module is not named after them.
 */
const misnamedEntries = (workspace: Workspace): readonly Violation[] => {
  return Array.flatMap(workspace.exports, (entry) => {
    const expected = expectedFileName(workspace, entry);

    if (isPattern(entry) || isBuildOutput(entry) || fileName(entry.target) === expected) {
      return [];
    }

    const condition = Array.contains(entry.conditions, BROWSER_CONDITION) ? ` under the ${BROWSER_CONDITION} condition` : '';

    return [
      violation(
        'entry-module',
        `${workspace.folder}: ${entry.subpath} -> ${entry.target}`,
        `${workspace.folder} (${workspace.name}) exports ${entry.subpath}${condition} from ${entry.target}: an entry module is named after its export, so this one is ${expected} (${RULE})`,
      ),
    ];
  });
};

/**
 * The entry modules not named after their export: one violation per target of a workspace's `exports` whose file name
 * differs from the one its subpath and conditions give. Patterns and build output are left out; a `bin` keeps its own
 * name.
 */
export const entryModuleViolations = (workspaces: readonly Workspace[]): readonly Violation[] => {
  return Array.flatMap(workspaces, misnamedEntries);
};
