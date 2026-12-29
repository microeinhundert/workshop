// @public-surface: part of workspace-checks's public surface, so a change here updates its docs in the same change.

import { Array, Boolean, Effect, HashSet, pipe, Result, Schema, String } from 'effect';

import type { CheckContext, Finding } from '#src/features/check/model/check.ts';
import { checkConstructor, type ConstructedCheckEntry } from '#src/features/config/model/check-constructor.ts';
import { type ExportUsage, exportUsages, type LinkedModule } from '#src/features/exports/model/export-usage.ts';
import { packageMap, publishedFiles, type ResolveScope, resolveSpecifier } from '#src/features/exports/model/module-resolution.ts';
import { scanModule } from '#src/features/exports/model/module-scan.ts';
import { declaredFile } from '#src/shared/lib/declared-file.ts';

/**
 * The files whose imports and exports the check reads: JavaScript and TypeScript modules.
 */
const MODULE_FILE = /\.(?:[cm]?[jt]s|[jt]sx)$/u;

/**
 * A declaration file.
 */
const DECLARATION_FILE = /\.d\.[cm]?ts$/u;

/**
 * A tool's configuration module (`vite.config.ts`), which its tool loads: a root.
 */
const CONFIG_FILE = /\.config\.[cm]?[jt]s$/u;

/**
 * A module Storybook loads: the stories of a part (`button.stories.tsx`) and its own configuration: a root.
 */
const STORYBOOK_FILE = /(?:\.stories\.[cm]?[jt]sx?$|(?:^|\/)\.storybook\/)/u;

/**
 * A test module by its name (`a.test.ts`, `a.spec.ts`).
 */
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/u;

/**
 * The options of `unused-exports`: the roots beside the published entries and the folders that hold tests.
 */
const UnusedExportsOptionsSchema = Schema.Struct({
  roots: Schema.Array(Schema.NonEmptyString)
    .annotate({
      description:
        "Files and folders whose exports something outside the repository uses, beside the targets of each workspace's `exports`, its `bin`, the `*.config.*` files, and the `*.stories.*` files and `.storybook/` folders of Storybook, which are always roots: a file, or a folder that holds them, relative to the repository root, or to the folder of the configuration file that writes the entry when it starts with `./` or `../`.",
      examples: [['scripts']],
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  testFolders: Schema.Array(Schema.NonEmptyString)
    .annotate({
      description:
        'The names of the folders whose modules are tests: they import what a workspace exports but are not reported themselves, and an export only they import is a test-only export. A module named `*.test.*` or `*.spec.*` is a test wherever it sits.',
      examples: [['tests', '__tests__']],
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(['tests']))),
});

/**
 * The options of `unused-exports`, decoded.
 */
type UnusedExportsOptions = typeof UnusedExportsOptionsSchema.Type;

/**
 * Whether a module is a test: it sits in a folder of the given names, or is named like a test.
 */
const isTestModule = (testFolders: readonly string[], path: string): boolean => {
  if (TEST_FILE.test(path)) {
    return true;
  }

  return pipe(
    path,
    String.split('/'),
    Array.dropRight(1),
    Array.some((segment) => {
      return Array.contains(testFolders, segment);
    }),
  );
};

/**
 * Whether a path is one of the roots or inside one.
 */
const isUnder = (roots: readonly string[], path: string): boolean => {
  return Array.some(roots, (root) => {
    return path === root || pipe(path, String.startsWith(`${root}/`));
  });
};

/**
 * The finding of an export: where it is, why it is reported and what to do.
 */
const usageFinding = ({ file, kind, name }: ExportUsage): Finding => {
  if (kind !== 'test-only') {
    return {
      fix: `Remove the \`export\` of ${name} (and ${name} itself where nothing else in ${file} uses it), or import it where it is needed.`,
      message: `${file} exports ${name}, which no module outside it imports.`,
      subject: `${file}: unused export ${name}`,
    };
  }

  return {
    fix: `Remove the export if the tests can do without it, or move ${name} next to the tests; keep it exported only if a module outside the tests needs it.`,
    message: `${file} exports ${name}, which only tests import.`,
    subject: `${file}: test-only export ${name}`,
  };
};

/**
 * The files and packages an import resolves against.
 */
const scopeOf = (context: CheckContext): ResolveScope => {
  return {
    files: HashSet.fromIterable(
      Array.map(context.files, ({ path }) => {
        return path;
      }),
    ),
    packages: Array.map(context.workspaces, packageMap),
  };
};

/**
 * The modules of the given files, each read and linked to the files its specifiers name.
 */
const linkedModules = (scope: ResolveScope, options: UnusedExportsOptions, context: CheckContext): readonly LinkedModule[] => {
  const sources = Array.filter(context.files, ({ path }) => {
    return MODULE_FILE.test(path) && !DECLARATION_FILE.test(path);
  });

  return Array.map(sources, ({ path, text }): LinkedModule => {
    return {
      isTest: isTestModule(options.testFolders, path),
      path,
      scan: scanModule(text),
      targets: (specifier) => {
        return resolveSpecifier(scope, path, specifier);
      },
    };
  });
};

/**
 * The roots among the modules: configuration modules, the ones Storybook
 * loads, the ones the options name and the ones a package publishes.
 */
const rootPaths = (scope: ResolveScope, modules: readonly LinkedModule[], extraRoots: readonly string[]): readonly string[] => {
  const published = HashSet.fromIterable(
    Array.flatMap(scope.packages, (owner) => {
      return publishedFiles(scope, owner);
    }),
  );

  return Array.filterMap(modules, ({ path }) => {
    if (Boolean.some([CONFIG_FILE.test(path), STORYBOOK_FILE.test(path), isUnder(extraRoots, path), HashSet.has(published, path)])) {
      return Result.succeed(path);
    }

    return Result.failVoid;
  });
};

/**
 * The modules a workspace holds that are neither tests nor roots, by path: the ones whose exports are reported.
 */
const subjectPaths = (scope: ResolveScope, modules: readonly LinkedModule[], roots: readonly string[]): readonly string[] => {
  /**
   * Whether a path sits in a workspace's folder.
   */
  const isInWorkspace = (path: string): boolean => {
    return Array.some(scope.packages, ({ folder }) => {
      return pipe(path, String.startsWith(`${folder}/`));
    });
  };

  return pipe(
    modules,
    Array.filterMap(({ isTest, path }) => {
      if (Boolean.every([!isTest, isInWorkspace(path), !Array.contains(roots, path)])) {
        return Result.succeed(path);
      }

      return Result.failVoid;
    }),
    Array.sort(String.Order),
  );
};

/**
 * The paths of the options' roots, relative to the repository root.
 */
const optionRoots = (options: UnusedExportsOptions, entry: ConstructedCheckEntry, context: CheckContext) => {
  return Effect.forEach(
    options.roots,
    (root) => {
      return Effect.map(
        declaredFile(
          {
            configFolder: entry.configFolder,
            root: context.root,
          },
          root,
        ),
        ({ relative }) => {
          return relative;
        },
      );
    },
    {
      concurrency: 1,
    },
  );
};

/**
 * `unused-exports`: every export of a workspace's source that no module outside its own file imports
 * (`unused export`), or that only tests import (`test-only export`). The roots are the targets of each
 * workspace's `exports`, its `bin` entries, the `*.config.*` files, the files Storybook loads and the
 * options' roots. An import reaches an export through the barrels in between: a barrel's re-export counts
 * where something imports that name from the barrel, and `export *` forwards the names its importers ask for.
 */
export const UNUSED_EXPORTS_CONSTRUCTOR = checkConstructor({
  make: (options, entry) => {
    return {
      id: entry.id,
      run: Effect.fnUntraced(function* (context) {
        const extraRoots = yield* optionRoots(options, entry, context);
        const scope = scopeOf(context);
        const modules = linkedModules(scope, options, context);

        const roots = rootPaths(scope, modules, extraRoots);

        return Array.map(exportUsages(modules, roots, subjectPaths(scope, modules, roots)), usageFinding);
      }),
    };
  },
  name: 'unused-exports',
  options: UnusedExportsOptionsSchema,
});
