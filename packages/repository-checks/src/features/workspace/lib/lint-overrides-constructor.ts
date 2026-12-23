import { thrownText } from '@microeinhundert/effect-kit';
import { checkConstructor, type CheckContext, type Finding, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, Path, Predicate, Result, String } from 'effect';

import { lintOverrides } from '#src/features/workspace/lib/lint-config.ts';
import { type LintedPackage, stalePatterns } from '#src/features/workspace/lib/lint-overrides.ts';

/**
 * The configuration of a package that lints, in its folder.
 */
const CONFIG_FILE = 'vite.config.ts';

/**
 * How to fix a pattern that matches nothing.
 */
const STALE_FIX = 'Remove the pattern from the override, and the override where it names no other, or write the path its file moved to.';

/**
 * How to fix a configuration that does not load.
 */
const UNLOADABLE_FIX = 'Install the workspace (`npm ci` at the repository root), then make the configuration load.';

/**
 * How many of the packages that share an override its finding names: every package holds one of the house preset.
 */
const TOLD = 3;

/**
 * How many configurations Node loads at once.
 */
const LOADS = 4;

/**
 * The packages that lint, those with a {@link CONFIG_FILE}, each by its folder with the paths of its files from it.
 */
const lintingPackages = ({ trackedPaths, untrackedPaths, workspaces }: CheckContext) => {
  const repositoryPaths = Array.appendAll(trackedPaths, untrackedPaths);

  return Array.filterMap(workspaces, ({ folder }) => {
    const start = `${folder}/`;

    const paths = Array.filterMap(repositoryPaths, (path) => {
      if (!String.startsWith(path, start)) {
        return Result.failVoid;
      }

      return Result.succeed(String.slice(path, start.length));
    });

    if (!Array.contains(paths, CONFIG_FILE)) {
      return Result.failVoid;
    }

    return Result.succeed({
      folder,
      paths,
    });
  });
};

/**
 * A package with the overrides its configuration holds; fails with the finding of a configuration that does not load.
 */
const linted = Effect.fnUntraced(function* (root: string, { folder, paths }: Omit<LintedPackage, 'overrides'>) {
  const path = yield* Path.Path;

  return yield* Effect.mapBoth(lintOverrides(path.join(root, folder, CONFIG_FILE)), {
    onFailure: ({ cause }): Finding => {
      return {
        fix: UNLOADABLE_FIX,
        message: `${folder}/${CONFIG_FILE} could not be loaded, so its lint overrides are not checked: ${thrownText(cause)}`,
        subject: `${folder}/${CONFIG_FILE}`,
      };
    },
    onSuccess: (overrides): LintedPackage => {
      return {
        folder,
        overrides,
        paths,
      };
    },
  });
});

/**
 * The finding of a pattern that matches no file of the packages whose configuration holds it. Its subject names the
 * package, or says that several share the override.
 */
const staleFinding = (folders: readonly string[], pattern: string): Finding => {
  const names = Array.join(Array.take(folders, TOLD), ', ');

  if (Predicate.isTupleOfAtLeast(folders, 2)) {
    const more = folders.length > TOLD ? ', …' : '';

    return {
      fix: STALE_FIX,
      message: `A lint override that ${folders.length} packages share (${names}${more}) names \`${pattern}\`, which matches no file there.`,
      subject: `shared: ${pattern}`,
    };
  }

  return {
    fix: STALE_FIX,
    message: `A lint override of ${names} names \`${pattern}\`, which matches no file there.`,
    subject: `${names}: ${pattern}`,
  };
};

/**
 * Builds the `lint-overrides` Check: every file pattern of a lint override matches a file of its package, since an
 * exemption whose file is gone reads as a live decision, and a new file of that name would inherit it. It evaluates
 * each package's `vite.config.ts` rather than reading its text, so a pattern a constant or a function gives counts too,
 * and an override several packages share is judged by the files of them all. A configuration that does not load is
 * reported, and the others are still checked.
 */
export const LINT_OVERRIDES_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: Effect.fnUntraced(function* (context) {
        const [packages, unloadable] = yield* Effect.partition(
          lintingPackages(context),
          (linting) => {
            return linted(context.root, linting);
          },
          {
            concurrency: LOADS,
          },
        );

        const stale = Array.map(stalePatterns(packages), ({ folders, pattern }) => {
          return staleFinding(folders, pattern);
        });

        return [...unloadable, ...stale];
      }),
    };
  },
  name: 'lint-overrides',
  options: NoOptionsSchema,
});
