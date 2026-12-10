import { Array, Effect, FileSystem, Path, pipe, Result, String } from 'effect';

import type { BuiltPage } from '#src/shared/model/site-links.ts';
import { SiteNotBuilt } from '#tests/helpers/built-site-failures.ts';

/**
 * The folder the build lays the site out in, as GitHub Pages serves it below the base path.
 */
export const BUILT_SITE = 'dist/pages';

/**
 * The file of a folder that Pages serves at the folder's path.
 */
const INDEX_FILE = 'index.html';

/**
 * Fails with the command that builds the site when the folder of the built site is missing, as it is in a checkout that
 * has not been built, instead of the bare `ENOENT` of reading it or the 404 of serving it.
 */
export const checkBuiltSite = Effect.fn('checkBuiltSite')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const built = yield* fileSystem.exists(folder);

  if (!built) {
    return yield* SiteNotBuilt.make({
      message: `${folder} is missing: the suites of the built site read the build, so build it first with \`npm run build\` in the docs app of the project (or \`npx turbo run build --filter=...@microeinhundert/docs\`).`,
    });
  }

  return folder;
});

/**
 * The pages of the built site by their path below the base path (`docs/guides/first-steps`, the landing page as the
 * empty path), which Pages serves from each folder's `index.html`.
 */
export const builtPagePaths = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* checkBuiltSite(BUILT_SITE);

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
