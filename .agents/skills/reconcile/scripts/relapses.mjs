import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { argumentsOr, enterRoot, git, lines, print } from './git-lib.mjs';

/**
 * A code file's path.
 */
const CODE_FILE = /\.m?[jt]sx?$/u;

/**
 * The start of a top-level definition: a module's own helper, not a local variable inside a function.
 */
const DEFINITION_START = String.raw`^(?:export\s+)?(?:const|let|(?:async\s+)?function\*?|class)\s+`;

/**
 * Every top-level definition of a module, with its name.
 */
const DEFINITION = new RegExp(String.raw`${DEFINITION_START}(?<name>[A-Za-z_$][\w$]*)`, 'gmu');

/**
 * A named import, with its list of names and the module it comes from.
 */
const NAMED_IMPORT = /import\s+(?:type\s+)?\{(?<list>[^}]*)\}\s+from\s+'(?<from>[^']+)'/gu;

/**
 * The names a module's text defines at its top level.
 */
const definitionsOf = (text) => {
  return new Set(
    [...text.matchAll(DEFINITION)].map((match) => {
      return match.groups.name;
    }),
  );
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
  const before = git(['show', `${base}:${path}`]);
  const after = git(['show', `${source}:${path}`]);
  const kept = definitionsOf(after);
  const imported = sharedImportsOf(before);

  const removed = [...definitionsOf(before)].filter((name) => {
    return !kept.has(name);
  });

  const gained = [...sharedImportsOf(after)].filter((name) => {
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
  const changed = lines(git(['diff', '--name-only', '--no-renames', '--diff-filter=M', base, source]));

  return changed
    .filter((path) => {
      return CODE_FILE.test(path);
    })
    .flatMap((path) => {
      return replacementIn(path, base, source);
    });
};

/**
 * The files among the target's that define a name again without importing the shared replacement, each as the lines
 * of its report.
 */
const relapsesOf = (replacement, name, targetFiles) => {
  const escaped = name.replaceAll('$', String.raw`\$`);
  const pattern = new RegExp(String.raw`${DEFINITION_START}${escaped}\b`, 'mu');

  return targetFiles.flatMap((file) => {
    const imports = sharedImportsOf(file.text);

    const isAdopted = replacement.gained.some((gained) => {
      return imports.has(gained);
    });

    if (!pattern.test(file.text) || isAdopted) {
      return [];
    }

    return [[`${file.path} defines ${name}`, `    the source removed it from ${replacement.path} and imported ${replacement.gained.join(', ')}`]];
  });
};

/**
 * Finds relapses: a local helper the source replaced with a shared import, defined again by code the target added or
 * changed since the fork. These are the conventions no lint rule carries, which the root check cannot find (the
 * source deleted a file's own `filesFixture` and imported test-kit's `temporaryDirectory`; the target's rebuilt
 * package defines its own `filesFixture` again).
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

  const replacements = replacementsOf(base, source);

  const targetFiles = lines(git(['diff', '--name-only', '--diff-filter=AM', base, target]))
    .filter((path) => {
      return CODE_FILE.test(path) && existsSync(join(top, path));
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
