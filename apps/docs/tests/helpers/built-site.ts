import { Array, Config, Effect, FileSystem, Option, Path, pipe, Result, String } from 'effect';

import { changedSinceBuild } from '#src/shared/lib/source-hashes.ts';
import type { BuiltPage } from '#src/shared/model/site-links.ts';
import { SITE_SOURCES, SOURCE_HASHES_FILE } from '#src/shared/model/site-sources.ts';
import { PageFilterMatchesNothing, SiteNotBuilt } from '#tests/helpers/built-site-failures.ts';

/**
 * The folder the build lays the site out in, as GitHub Pages serves it below the base path. The shared suites read it,
 * and `SITE_SOURCES`, below the working directory, where a docs app's test run is; a suite that names its app resolves
 * them from its own file with `builtSiteOf`.
 */
export const BUILT_SITE = 'dist/pages';

/**
 * The file of a folder that Pages serves at the folder's path.
 */
const INDEX_FILE = 'index.html';

/**
 * The first file of the source folders whose content differs from what the build recorded, where the site has an index
 * page; none where it has no index page, which is no site built. A build with no record counts as changed.
 */
const changedSource = Effect.fn('changedSource')(function* (folder: string, sources: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const indexed = yield* fileSystem.exists(path.join(folder, INDEX_FILE));

  if (!indexed) {
    return Option.none();
  }

  return yield* changedSinceBuild(path.join(path.dirname(folder), SOURCE_HASHES_FILE), sources);
});

/**
 * Fails with the command that rebuilds the site when a source file changed since the build, or when the build has no
 * record of its sources, which a missing record of hashes (`changedSinceBuild` names it as the changed file) means.
 */
const failWhenStale = Effect.fn('failWhenStale')(function* (folder: string, changed: Option.Option<string>) {
  const path = yield* Path.Path;

  if (
    Option.exists(changed, (file) => {
      return path.basename(file) === SOURCE_HASHES_FILE;
    })
  ) {
    return yield* SiteNotBuilt.make({
      message: `${folder} records no hashes of the files it is built from (${SOURCE_HASHES_FILE} is missing beside it, as in a build of before the record or a partial \`dist/\`): the suites of the built site read the build, so rebuild it with \`npm run build\` in the docs app of the project (or \`npx turbo run build --filter=...@microeinhundert/docs\`).`,
    });
  }

  if (Option.isSome(changed)) {
    return yield* SiteNotBuilt.make({
      message: `${folder} is older than the files it is built from (${changed.value} differs from the build): the suites of the built site read the build, so rebuild it with \`npm run build\` in the docs app of the project (or \`npx turbo run build --filter=...@microeinhundert/docs\`).`,
    });
  }
});

/**
 * Fails with the command that builds the site when the folder of the built site is missing, as it is in a checkout that
 * has not been built, instead of the bare `ENOENT` of reading it or the 404 of serving it; and, with the folders the
 * build reads, when the content of one of their files is not what the build recorded, which a suite would read as a
 * site the change broke; the times of the files are no measure, since a checkout and a cache restore set them anew.
 */
export const checkBuiltSite = Effect.fn('checkBuiltSite')(function* (folder: string, sources: readonly string[] = []) {
  const fileSystem = yield* FileSystem.FileSystem;
  const built = yield* fileSystem.exists(folder);

  if (!built) {
    return yield* SiteNotBuilt.make({
      message: `${folder} is missing: the suites of the built site read the build, so build it first with \`npm run build\` in the docs app of the project (or \`npx turbo run build --filter=...@microeinhundert/docs\`).`,
    });
  }

  const changed = yield* changedSource(folder, sources);

  yield* failWhenStale(folder, changed);

  return folder;
});

/**
 * The folder of the built site of a docs app, given the app's folder, checked as `checkBuiltSite` does with the
 * folders the build reads.
 */
export const builtSiteOf = Effect.fn('builtSiteOf')(function* (app: string) {
  const path = yield* Path.Path;

  return yield* checkBuiltSite(
    path.join(app, BUILT_SITE),
    Array.map(SITE_SOURCES, (source) => {
      return path.join(app, source);
    }),
  );
});

/**
 * The pages of the built site by their path below the base path (`docs/guides/first-steps`, the landing page as the
 * empty path), which Pages serves from each folder's `index.html`.
 */
export const builtPagePaths = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* checkBuiltSite(BUILT_SITE, SITE_SOURCES);

  const files = yield* fileSystem.readDirectory(BUILT_SITE, {
    recursive: true,
  });

  return pipe(
    files,
    Array.filterMap((file) => {
      if (file !== INDEX_FILE && !pipe(file, String.endsWith(`/${INDEX_FILE}`))) {
        return Result.failVoid;
      }

      return Result.succeed(pipe(file, String.slice(0, -INDEX_FILE.length), String.replace(/\/$/u, '')));
    }),
    Array.sort(String.Order),
  );
});

/**
 * The environment variable that limits the browser suites to some pages: a comma-separated list of text each chosen
 * page's path holds, so a change to one page checks that page alone (`DOCS_PAGES=guides/first-steps npm test`).
 */
export const PAGES_VARIABLE = 'DOCS_PAGES';

/**
 * The pages a browser suite visits, and whether they are all the built site's pages.
 */
export interface SelectedPages {
  readonly complete: boolean;
  readonly paths: readonly string[];
}

/**
 * The entries of a comma-separated filter, trimmed, without the empty ones.
 */
const filterEntries = (filter: string) => {
  return pipe(
    filter,
    String.split(','),
    Array.flatMap((entry) => {
      return pipe(entry, String.trim, Option.liftPredicate(String.isNonEmpty), Option.toArray);
    }),
  );
};

/**
 * How many page paths a failure of the filter lists.
 */
const LISTED_PAGES = 20;

/**
 * The page paths a filter could have matched, as a failure lists them: the first {@link LISTED_PAGES}, then how many
 * more there are.
 */
const pageListing = (paths: readonly string[]) => {
  const listed = pipe(
    paths,
    Array.take(LISTED_PAGES),
    Array.map((page) => {
      return `\`${page}\``;
    }),
    Array.join(', '),
  );

  const rest = paths.length - LISTED_PAGES;

  if (rest <= 0) {
    return listed;
  }

  return `${listed} and ${rest} more`;
};

/**
 * The pages whose path holds an entry of the filter, a comma-separated list; every page without one. A filter that
 * matches no page fails, since a run that visited none would pass.
 */
export const selectPagePaths = Effect.fn('selectPagePaths')(function* (paths: readonly string[], filter: Option.Option<string>) {
  if (Option.isNone(filter)) {
    const all: SelectedPages = {
      complete: true,
      paths,
    };

    return all;
  }

  const entries = filterEntries(filter.value);

  const chosen = Array.filter(paths, (page) => {
    return Array.some(entries, (entry) => {
      return pipe(page, String.includes(entry));
    });
  });

  if (!Array.isReadonlyArrayNonEmpty(chosen)) {
    return yield* PageFilterMatchesNothing.make({
      message: `${PAGES_VARIABLE}=${filter.value} matches no page of the built site: it lists text that a page's path holds, comma-separated (\`docs/guides/first-steps\` or \`first-steps\`). The built pages: ${pageListing(paths)}.`,
    });
  }

  const partial: SelectedPages = {
    complete: false,
    paths: chosen,
  };

  return partial;
});

/**
 * The pages the browser suites visit: every page of the built site, or those `DOCS_PAGES` names
 * ({@link selectPagePaths}).
 */
export const selectedPagePaths = Effect.gen(function* () {
  const paths = yield* builtPagePaths;
  const filter = yield* Config.String(PAGES_VARIABLE).pipe(Config.option);

  return yield* selectPagePaths(paths, filter);
});

/**
 * Every page of the built site with its HTML, by its path below the base path, and the paths of the other files the
 * site serves.
 */
export const builtSite = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const paths = yield* builtPagePaths;

  const files = yield* fileSystem.readDirectory(BUILT_SITE, {
    recursive: true,
  });

  const pages = yield* Effect.forEach(
    paths,
    Effect.fn('builtPage')(function* (page: string) {
      const html = yield* fileSystem.readFileString(path.join(BUILT_SITE, page, INDEX_FILE));

      const built: BuiltPage = {
        html,
        path: page,
      };

      return built;
    }),
    {
      concurrency: 8,
    },
  );

  return {
    files,
    pages,
  };
});
