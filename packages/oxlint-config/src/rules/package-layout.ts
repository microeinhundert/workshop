import { existsSync } from 'node:fs';
import { dirname, join, parse, relative, sep } from 'node:path';

import { Array, Option, pipe, Predicate, String } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

/**
 * The folders of a package that hold TypeScript modules: its source (test support included), its tests, the commands
 * its `package.json` scripts run and the modules its configuration files import.
 */
const CODE_FOLDERS: readonly string[] = ['scripts', 'src', 'tests', 'tooling'];

/**
 * The TypeScript module extensions Oxlint lints.
 */
const TYPESCRIPT_FILE = /\.[cm]?tsx?$/u;

/**
 * The ending of a configuration file at the package root.
 */
const CONFIG_SUFFIX = '.config.ts';

/**
 * The directories from a file's directory up to the filesystem root, nearest first.
 */
const ancestors = (directory: string): readonly string[] => {
  const parent = dirname(directory);

  if (parent === directory) {
    return [directory];
  }

  return [directory, ...ancestors(parent)];
};

/**
 * The package a file belongs to: its nearest ancestor directory that holds a `package.json`. It is found from the
 * file's own path, never from the working directory, because Oxlint runs from the repository root, a package or an
 * editor, and lints files of several packages in one run.
 */
const packageRoot = (filename: string): Option.Option<string> => {
  return Array.findFirst(ancestors(parse(filename).dir), (directory) => {
    return existsSync(join(directory, 'package.json'));
  });
};

/**
 * Whether a path relative to its package root is a module of a code folder or a root configuration file.
 */
const isInLayout = (relativePath: string): boolean => {
  const segments = String.split(relativePath, sep);

  if (segments.length === 1) {
    return pipe(relativePath, String.endsWith(CONFIG_SUFFIX));
  }

  return Option.exists(Array.head(segments), (folder) => {
    return Array.contains(CODE_FOLDERS, folder);
  });
};

/**
 * Keeps every TypeScript module of a workspace package in one of four folders, each with one meaning: `src/` (source,
 * test support included), `tests/` (tests mirroring `src/`, `scripts/` and `tooling/`), `scripts/` (commands that
 * `package.json` scripts run, with their helpers) and `tooling/` (modules the package's own configuration files
 * import). At the package root only configuration files (`*.config.ts`) may sit. A file outside any package (no
 * `package.json` above it) is not checked.
 */
export const packageLayout = defineRule({
  create: (context) => {
    return {
      Program: (node) => {
        if (!TYPESCRIPT_FILE.test(context.filename)) {
          return;
        }

        const misplaced = Option.filter(
          Option.map(packageRoot(context.filename), (root) => {
            return relative(root, context.filename);
          }),
          Predicate.not(isInLayout),
        );

        if (Option.isNone(misplaced)) {
          return;
        }

        context.report({
          data: {
            path: misplaced.value,
          },
          messageId: 'misplaced',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require every TypeScript module of a package to live in src/, tests/, scripts/ or tooling/, or be a root *.config.ts.',
    },
    messages: {
      misplaced: '`{{path}}` is outside the package layout. Keep source in `src/`, tests in `tests/`, commands in `scripts/` and modules that configuration files import in `tooling/`; only `*.config.ts` files sit at the package root.',
    },
    type: 'problem',
  },
});
