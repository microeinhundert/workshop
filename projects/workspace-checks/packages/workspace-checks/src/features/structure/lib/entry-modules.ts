import { Array, Function, Option, pipe, String } from 'effect';

import type { Finding } from '#src/features/check/model/check.ts';
import type { Layout, Naming } from '#src/features/config/model/repository-description.ts';
import { ownName } from '#src/features/structure/model/package-names.ts';
import { PACKAGE_SUBPATH, type PackageExport } from '#src/shared/model/package-exports.ts';
import type { CheckedWorkspace } from '#src/shared/model/workspace.ts';

/**
 * The condition whose entry module carries its own suffix beside the module of the other conditions.
 */
const BROWSER_CONDITION = 'browser';

/**
 * The condition whose target declares the types of the module the other conditions point at.
 */
const TYPES_CONDITION = 'types';

/**
 * The extension of a declaration file.
 */
const DECLARATION_EXTENSION = '.d.ts';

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
const RULE = `the package itself takes the package's name without its scope and project, a subpath its own path with "/" as "-", the "browser" condition adds "-browser", and a subpath that names a file takes that file's name, its declaration under the "types" condition`;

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
 * What the entry-module check reads besides the workspaces: the layout and naming rule a package's own name comes from.
 */
export interface EntryModuleScope {
  readonly layout: Layout;
  readonly naming: Naming;
}

/**
 * Whether a subpath names a file rather than a module: its last segment has an extension (`./base.json`,
 * `./rule-kit/node-types.ts`).
 */
const namesFile = (subpath: string): boolean => {
  return subpath !== PACKAGE_SUBPATH && String.isNonEmpty(extensionOf(fileName(subpath)));
};

/**
 * The file name a subpath that names a file asks of its target: the file's own name, and under the `types` condition
 * the declaration of that file (`./tokens.module.css` → `tokens.module.css.d.ts`) when the file is not one itself.
 */
const namedFile = (conditions: readonly string[], subpath: string): string => {
  const named = fileName(subpath);

  if (!Array.contains(conditions, TYPES_CONDITION) || pipe(named, String.endsWith(DECLARATION_EXTENSION))) {
    return named;
  }

  return pipe(named, String.concat(DECLARATION_EXTENSION));
};

/**
 * The file name an export's module should have: the file a subpath names (its declaration under `types`), or else the
 * package's short name for the package itself and the subpath with `/` as `-` for a subpath, `-browser` added under
 * the `browser` condition, with the extension of the module it points at.
 */
const expectedFileName = (scope: EntryModuleScope, workspace: CheckedWorkspace, { conditions, subpath, target }: PackageExport): string => {
  if (namesFile(subpath)) {
    return namedFile(conditions, subpath);
  }

  const exported = subpath === PACKAGE_SUBPATH ? ownName(scope.naming, scope.layout, workspace) : pipe(withoutRelativePrefix(subpath), String.replaceAll('/', '-'));
  const suffix = Array.contains(conditions, BROWSER_CONDITION) ? `-${BROWSER_CONDITION}` : '';

  return pipe(exported, String.concat(suffix), String.concat(extensionOf(fileName(target))));
};

/**
 * The exports of one workspace whose module is not named after them.
 */
const misnamedEntries = (scope: EntryModuleScope, workspace: CheckedWorkspace): readonly Finding[] => {
  return Array.flatMap(workspace.exports, (entry) => {
    const expected = expectedFileName(scope, workspace, entry);

    if (isPattern(entry) || isBuildOutput(entry) || fileName(entry.target) === expected) {
      return [];
    }

    const condition = Array.contains(entry.conditions, BROWSER_CONDITION) ? ` under the ${BROWSER_CONDITION} condition` : '';

    return [
      {
        fix: `Name the module ${expected}: ${RULE}.`,
        message: `${workspace.folder} (${workspace.name}) exports ${entry.subpath}${condition} from ${entry.target}, a module not named after its export.`,
        subject: `${workspace.folder}: ${entry.subpath} -> ${entry.target}`,
      },
    ];
  });
};

/**
 * The entry modules not named after their export: one finding per target of a workspace's `exports` whose file name
 * differs from the one its subpath and conditions give. Patterns and build output are left out; a `bin` keeps its own
 * name.
 */
export const entryModuleViolations = (scope: EntryModuleScope, workspaces: readonly CheckedWorkspace[]): readonly Finding[] => {
  return Array.flatMap(workspaces, (workspace) => {
    return misnamedEntries(scope, workspace);
  });
};
