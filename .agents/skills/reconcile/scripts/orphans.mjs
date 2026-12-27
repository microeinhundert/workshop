import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { enterRoot, git } from './git-lib.mjs';
import { argumentsOr, lines, print } from './script-lib.mjs';

/**
 * A code file's path.
 */
const CODE_FILE = /\.m?[jt]sx?$/u;

/**
 * A path inside a `test` or `tests` folder, or a test file.
 */
const TEST_FILE = /(?:^|\/)tests?\/|\.test\.[cm]?[jt]sx?$/u;

/**
 * A declaration a module exports, with its name.
 */
const EXPORTED_DECLARATION = /export\s+(?:declare\s+)?(?:const|let|var|async\s+function\*?|function\*?|class|abstract\s+class|interface|type|enum)\s+(?<name>[A-Za-z_$][\w$]*)/gu;

/**
 * The code files `git grep` searches for importers.
 */
const CODE_PATHSPECS = ['*.ts', '*.tsx', '*.mts', '*.js', '*.mjs'];

/**
 * How many files of each list a line of the report names.
 */
const LOST_SHOWN = 2;

/**
 * How many files that still import an export a line of the report names.
 */
const LEFT_SHOWN = 4;

/**
 * Whether a path is a test.
 */
const isTest = (path) => {
  return TEST_FILE.test(path);
};

/**
 * The names a module's text exports through a declaration.
 */
const exportsOf = (text) => {
  return new Set(
    [...text.matchAll(EXPORTED_DECLARATION)].map((match) => {
      return match.groups.name;
    }),
  );
};

/**
 * The code files outside tests that import an export, at a ref or, where the ref is `null`, in the working tree. Only
 * an import line counts, so a local symbol of the same name elsewhere and the word in prose do not.
 */
const importersOf = (name, definedIn, ref) => {
  const search = ['grep', '-n', '-I', '-w', '-e', name];
  const scope = ['--', ...CODE_PATHSPECS];
  const importing = new RegExp(String.raw`^\s*import\s[^;]*\b${name.replaceAll('$', String.raw`\$`)}\b`, 'u');
  const hits = lines(git(ref === null ? [...search, ...scope] : [...search, ref, ...scope], ''));

  const files = hits.flatMap((hit) => {
    const rest = ref === null ? hit : hit.slice(ref.length + 1);
    const [file, , ...text] = rest.split(':');
    const isElsewhere = file !== definedIn && !isTest(file);

    if (!isElsewhere || !importing.test(text.join(':'))) {
      return [];
    }

    return [file];
  });

  return [...new Set(files)];
};

/**
 * The exports the source added: those of a code file it added, and the new ones of a code file it changed, where the
 * working tree still holds the file. Each comes with its file.
 */
const addedExports = (base, source, top) => {
  const changes = lines(git(['diff', '--name-status', '--no-renames', base, source])).map((line) => {
    return line.split('\t');
  });

  return changes.flatMap(([status, path]) => {
    const isSourceCode = CODE_FILE.test(path) && !isTest(path);

    if (!isSourceCode || !existsSync(join(top, path))) {
      return [];
    }

    const before = status === 'A' ? new Set() : exportsOf(git(['show', `${base}:${path}`], ''));
    const now = [...exportsOf(readFileSync(join(top, path), 'utf8'))];

    return now.flatMap((name) => {
      if (before.has(name)) {
        return [];
      }

      return [
        {
          name,
          path,
        },
      ];
    });
  });
};

/**
 * The report of one export that lost importers: "orphan" where no code imports it any more, "review" where some still
 * does.
 */
const reportOf = (candidate, lost) => {
  const left = importersOf(candidate.name, candidate.path, null);
  const more = left.length > LEFT_SHOWN ? ', …' : '';

  return [
    `${left.length === 0 ? 'orphan' : 'review'}  ${candidate.name}  (${candidate.path})`,
    `        lost ${lost.length} consumers, e.g. ${lost.slice(0, LOST_SHOWN).join(', ')}`,
    ...(left.length === 0 ? [] : [`        still named in ${left.slice(0, LEFT_SHOWN).join(', ')}${more}`]),
  ];
};

/**
 * Lists what the source added that lost its consumers in the merge: each export of a code file the source added, or
 * added to a file it changed, that code imported at the source tip in files the working tree no longer holds. Run it
 * during the merge, after the areas the target removed are gone. Such an export merged cleanly, so no conflict shows
 * it: a shared helper extracted for a deleted app, a check of a deleted feature.
 *
 * "orphan" means no code imports it any more. "review" means some code still does: read those files, since a
 * different symbol of the same name (a local helper in another package) counts too.
 *
 * Usage: `node orphans.mjs <base> <source>`, the base being the merge base the survey printed.
 */
const main = () => {
  const args = argumentsOr(2, 'node orphans.mjs <base> <source>');

  if (args === null) {
    return;
  }

  const [base, source] = args;
  const top = enterRoot();
  const candidates = addedExports(base, source, top);

  const reports = candidates.flatMap((candidate) => {
    const lost = importersOf(candidate.name, candidate.path, source).filter((file) => {
      return !existsSync(join(top, file));
    });

    if (lost.length === 0) {
      return [];
    }

    return [reportOf(candidate, lost)];
  });

  print(
    ...reports.flat(),
    `\n${reports.length} of ${candidates.length} exports the source added lost consumers. Done when each orphan is dropped (with its tests, its entry re-export, its docs and its manifest dependency) and each review is read and settled.`,
  );
};

main();
