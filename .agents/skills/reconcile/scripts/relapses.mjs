import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { areaOf, enterRoot, git, workspacesAt } from './git-lib.mjs';
import { argumentsOr, lines, print } from './script-lib.mjs';

/**
 * A code file's path.
 */
const CODE_FILE = /\.m?[jt]sx?$/u;

/**
 * The kinds of a top-level definition: a value, a function, a class or a type.
 */
const DEFINITION_KIND = String.raw`(?:const|let|(?:async\s+)?function\*?|class|interface|type)\s+`;

/**
 * The start of a top-level definition: a module's own helper, not a local variable inside a function.
 */
const DEFINITION_START = String.raw`^(?:export\s+)?${DEFINITION_KIND}`;

/**
 * A definition's name.
 */
const NAME = String.raw`(?<name>[A-Za-z_$][\w$]*)`;

/**
 * Every top-level definition of a module, with its name.
 */
const DEFINITION = new RegExp(`${DEFINITION_START}${NAME}`, 'gmu');

/**
 * Every top-level definition a module exports, with its name.
 */
const EXPORTED_DEFINITION = new RegExp(String.raw`^export\s+${DEFINITION_KIND}${NAME}`, 'gmu');

/**
 * A named import, with its list of names and the module it comes from.
 */
const NAMED_IMPORT = /import\s+(?:type\s+)?\{(?<list>[^}]*)\}\s+from\s+'(?<from>[^']+)'/gu;

/**
 * The names a module's text defines at its top level.
 */
const definitionsOf = (text, pattern = DEFINITION) => {
  return new Set(
    [...text.matchAll(pattern)].map((match) => {
      return match.groups.name;
    }),
  );
};

/**
 * The top-level definitions the source removed from a file it changed or deleted.
 */
const removedFrom = (path, base, source) => {
  const kept = definitionsOf(git(['show', `${source}:${path}`], ''));

  return [...definitionsOf(git(['show', `${base}:${path}`]))].filter((name) => {
    return !kept.has(name);
  });
};

/**
 * The code files a diff between two refs lists, of the given change kinds (`git diff --diff-filter`).
 */
const codeFilesChanged = (base, source, filter) => {
  return lines(git(['diff', '--name-only', '--no-renames', `--diff-filter=${filter}`, base, source])).filter((path) => {
    return CODE_FILE.test(path);
  });
};

/**
 * The bare names of an import list: without `type` and without an alias.
 */
const importedNames = (list) => {
  const names = list.split(',').map((entry) => {
    const [name] = entry.replace(/^\s*type\s+/u, '').split(/\s+as\s+/u);

    return name.trim();
  });

  return names.filter(Boolean);
};

/**
 * What a module's text imports from other packages, as `name from 'package'` entries; its own imports (`#…` and
 * relative paths) are left out.
 */
const sharedImportsOf = (text) => {
  const imports = [...text.matchAll(NAMED_IMPORT)].flatMap((match) => {
    const { from, list } = match.groups;
    const isOwn = from.startsWith('#') || from.startsWith('.');

    if (isOwn) {
      return [];
    }

    return importedNames(list).map((name) => {
      return `${name} from '${from}'`;
    });
  });

  return new Set(imports);
};

/**
 * What the source replaced in one file it changed: the top-level definitions it removed and the shared imports it
 * gained, where it did both.
 */
const replacementIn = (path, base, source) => {
  const removed = removedFrom(path, base, source);
  const imported = sharedImportsOf(git(['show', `${base}:${path}`]));

  const gained = [...sharedImportsOf(git(['show', `${source}:${path}`]))].filter((name) => {
    return !imported.has(name);
  });

  if (removed.length === 0 || gained.length === 0) {
    return [];
  }

  return [
    {
      gained,
      path,
      removed,
    },
  ];
};

/**
 * Each local helper the source replaced with a shared import, from the code files it changed.
 */
const replacementsOf = (base, source) => {
  return codeFilesChanged(base, source, 'M').flatMap((path) => {
    return replacementIn(path, base, source);
  });
};

/**
 * The definitions the files the source added export, each with the package that holds it; a file outside a workspace
 * exports nothing another package can import.
 */
const addedExportsOf = (base, source) => {
  const packages = new Map(
    workspacesAt(source).map((workspace) => {
      return [workspace.folder, workspace.name];
    }),
  );

  return codeFilesChanged(base, source, 'A').flatMap((path) => {
    const area = areaOf(path);
    const from = packages.get(area);

    if (from === undefined || from === null) {
      return [];
    }

    return [...definitionsOf(git(['show', `${source}:${path}`]), EXPORTED_DEFINITION)].map((name) => {
      return {
        area,
        from,
        name,
      };
    });
  });
};

/**
 * Each local helper the source moved into another workspace: a definition it removed from a file it changed or deleted
 * that a file it added to another workspace exports, which code imports from that package from then on (a project's
 * own `runTool`, moved into effect-kit).
 */
const movesOf = (base, source) => {
  const exported = addedExportsOf(base, source);

  return codeFilesChanged(base, source, 'MD').flatMap((path) => {
    const removed = new Set(removedFrom(path, base, source));

    const moved = exported.filter((definition) => {
      return removed.has(definition.name) && definition.area !== areaOf(path);
    });

    return moved.map((definition) => {
      return {
        gained: [`${definition.name} from '${definition.from}'`],
        path,
        removed: [definition.name],
      };
    });
  });
};

/**
 * Whether an import (`name from 'module'`) is the shared one, from its package or one of the package's entries.
 */
const isImportOf = (imported, gained) => {
  return imported === gained || imported.startsWith(`${gained.slice(0, -1)}/`);
};

/**
 * The files among the target's that define a name again without importing the shared replacement, each as the lines
 * of its report.
 */
const relapsesOf = (replacement, name, targetFiles) => {
  const escaped = name.replaceAll('$', String.raw`\$`);
  const pattern = new RegExp(String.raw`${DEFINITION_START}${escaped}\b`, 'mu');

  return targetFiles.flatMap((file) => {
    const imports = [...sharedImportsOf(file.text)];

    const isAdopted = replacement.gained.some((gained) => {
      return imports.some((imported) => {
        return isImportOf(imported, gained);
      });
    });

    if (!pattern.test(file.text) || isAdopted) {
      return [];
    }

    return [[`${file.path} defines ${name}`, `    the source removed it from ${replacement.path} and imported ${replacement.gained.join(', ')}`]];
  });
};

/**
 * Finds relapses: a local helper the source replaced with a shared import or moved into a shared package, defined
 * again by code the target added or changed since the fork. These are the conventions no lint rule carries, which the
 * root check cannot find (the source deleted a file's own `filesFixture` and imported test-kit's `temporaryDirectory`;
 * the target's rebuilt package defines its own `filesFixture` again).
 *
 * Usage: `node relapses.mjs <base> <source> <target>`.
 */
const main = () => {
  const args = argumentsOr(3, 'node relapses.mjs <base> <source> <target>');

  if (args === null) {
    return;
  }

  const [base, source, target] = args;
  const top = enterRoot();

  const replacements = [...replacementsOf(base, source), ...movesOf(base, source)];

  // Without renames: a file the target copied from one the source deleted (a removed project's package, rebuilt in
  // `packages/`) is new code to read, not a rename.
  const targetFiles = codeFilesChanged(base, target, 'AM')
    .filter((path) => {
      return existsSync(join(top, path));
    })
    .map((path) => {
      return {
        path,
        text: readFileSync(join(top, path), 'utf8'),
      };
    });

  const relapses = replacements.flatMap((replacement) => {
    return replacement.removed.flatMap((name) => {
      return relapsesOf(replacement, name, targetFiles);
    });
  });

  print(
    ...relapses.flat(),
    `\n${replacements.length} local helpers the source replaced with shared imports; ${relapses.length} defined again by the target's new code. Done when each is moved onto the shared import or named in the pull request with why it stays.`,
  );
};

main();
