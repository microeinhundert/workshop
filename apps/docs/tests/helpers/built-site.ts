import { Array, Config, Effect, FileSystem, Option, Path, pipe, Result, String } from 'effect';

import { docsBasePath } from '#src/app/vite/site-location.ts';
import { siteProblem } from '#src/shared/lib/site-problem.ts';
import type { BuiltPage } from '#src/shared/model/site-links.ts';
import { BUILT_SITE, INDEX_FILE } from '#src/shared/model/site-sources.ts';
import { PageFilterMatchesNothing, SiteNotBuilt } from '#tests/helpers/built-site-failures.ts';

/**
 * The folder of the built site of a docs app, given the app's folder. Fails with the command that builds the
 * site when the site is missing or built from other files than the current ones or for another base path
 * than the suites ask for (`siteProblem`), instead of the bare `ENOENT` of reading it or the 404 of serving
 * it, and since a suite would else judge a site the change is not in. `npm test` builds such a site first
 * (`buildSiteIfStale`); a run of Vitest alone does not. The shared suites read the site below the working
 * directory, where a docs app's test run is; a suite that names its app passes the folder from its own file.
 */
export const builtSiteOf = Effect.fn('builtSiteOf')(function* (app: string) {
  const path = yield* Path.Path;
  const basePath = yield* docsBasePath;
  const problem = yield* siteProblem(app, basePath);

  if (Option.isSome(problem)) {
    return yield* SiteNotBuilt.make({
      message: `${problem.value}: the suites of the built site read the build, so build it first with \`npm run build\` in the docs app of the project (or at the root, for every project).`,
    });
  }

  return path.join(app, BUILT_SITE);
});

/**
 * The pages of the built site by their path below the base path (`docs/guides/first-steps`, the landing page as the
 * empty path), which Pages serves from each folder's `index.html`.
 */
export const builtPagePaths = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;

  const site = yield* builtSiteOf('.');

  const files = yield* fileSystem.readDirectory(site, {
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
 * page's path holds, so a change to one page checks that page alone (`DOCS_PAGES=first-steps npm run test:every-page`).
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
 * The page paths a filter could have matched, as a failure lists
 * them: the first {@link LISTED_PAGES}, then how many more there are.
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
 * The pages the browser suites visit: every page of the built
 * site, or those `DOCS_PAGES` names ({@link selectPagePaths}).
 */
export const selectedPagePaths = Effect.gen(function* () {
  const paths = yield* builtPagePaths;
  const filter = yield* Config.String(PAGES_VARIABLE).pipe(Config.option);

  return yield* selectPagePaths(paths, filter);
});

/**
 * Every page of the built site with its HTML, by its path below
 * the base path, and the paths of the other files the site serves.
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
