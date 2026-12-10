import { Array, Effect, FileSystem, Function, Option, Path, pipe, Result, String } from 'effect';

import type { BuiltPage } from '#src/shared/model/site-links.ts';
import { SiteNotBuilt } from '#tests/helpers/built-site-failures.ts';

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
 * The folder of a docs app that holds its pages, written and generated.
 */
const CONTENT_FOLDER = 'content';

/**
 * The folders of a docs app that its build reads, below the app: the pages, written, and the examples they embed.
 */
export const SITE_SOURCES = [CONTENT_FOLDER, 'examples'];

/**
 * The pages below `content` that the build generates from the kit's code and the repository's glossary, ignored by git:
 * a test run's setup writes them again after the build, so they are never newer than the build in any sense that a
 * change of the pages is.
 */
const GENERATED_PAGES = ['docs/reference', 'docs/(guides)/glossary.mdx'];

/**
 * The modification time of a file, in milliseconds; zero for a folder, whose own time moves with whatever is written in
 * it, and where the file system does not report one.
 */
const changedAt = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* fileSystem.stat(file);

  if (info.type !== 'File') {
    return 0;
  }

  return Option.match(info.mtime, {
    onNone: Function.constant(0),
    onSome: (time) => {
      return time.getTime();
    },
  });
});

/**
 * The modification times of the files below a folder, none where it is not there.
 */
const changesBelow = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const there = yield* fileSystem.exists(folder);

  if (!there) {
    return [];
  }

  const files = yield* fileSystem.readDirectory(folder, {
    recursive: true,
  });

  const written = Array.filter(files, (file) => {
    return (
      path.basename(folder) !== CONTENT_FOLDER ||
      !Array.some(GENERATED_PAGES, (generated) => {
        return pipe(file, String.startsWith(generated));
      })
    );
  });

  return yield* Effect.forEach(
    written,
    (file) => {
      return changedAt(path.join(folder, file));
    },
    {
      concurrency: 8,
    },
  );
});

/**
 * Whether a file of the source folders was changed after the built site's index page was written; not where the site
 * has no index page, which is no site built.
 */
const isStale = Effect.fn('isStale')(function* (index: string, sources: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const indexed = yield* fileSystem.exists(index);

  if (!indexed) {
    return false;
  }

  const builtAt = yield* changedAt(index);

  const changes = yield* Effect.forEach(sources, changesBelow, {
    concurrency: 1,
  });

  return Array.some(Array.flatten(changes), (changedAtTime) => {
    return changedAtTime > builtAt;
  });
});

/**
 * Fails with the command that builds the site when the folder of the built site is missing, as it is in a checkout that
 * has not been built, instead of the bare `ENOENT` of reading it or the 404 of serving it; and, with the folders the
 * build reads, when one of their files is newer than the build, which a suite would read as a site the change broke.
 */
export const checkBuiltSite = Effect.fn('checkBuiltSite')(function* (folder: string, sources: readonly string[] = []) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const built = yield* fileSystem.exists(folder);

  if (!built) {
    return yield* SiteNotBuilt.make({
      message: `${folder} is missing: the suites of the built site read the build, so build it first with \`npm run build\` in the docs app of the project (or \`npx turbo run build --filter=...@microeinhundert/docs\`).`,
    });
  }

  const stale = yield* isStale(path.join(folder, INDEX_FILE), sources);

  if (stale) {
    return yield* SiteNotBuilt.make({
      message: `${folder} is older than the files it is built from: the suites of the built site read the build, so rebuild it with \`npm run build\` in the docs app of the project (or \`npx turbo run build --filter=...@microeinhundert/docs\`).`,
    });
  }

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
