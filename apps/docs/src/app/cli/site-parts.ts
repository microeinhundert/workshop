import { changedSource, hashSources, provideBuilt } from '@microeinhundert/effect-kit';
import { Array, Boolean, Effect, FileSystem, Function, Option, Path, pipe, String } from 'effect';
import { Digest } from 'effect/crypto';

import { SitePartNotReady, SitePathTaken } from '#src/app/cli/assemble-failures.ts';
import { FONTS_FOLDER } from '#src/app/cli/root-style.ts';
import { BUILD_RECORD_FILE, decodeBuildRecord, decodeSitePart, SITE_PART_FILE, type SitePart } from '#src/shared/model/site-part.ts';

/**
 * Where the shared apps that are parts of the site declare it, below the repository's root.
 */
const SITE_PART_GLOB = `apps/*/${SITE_PART_FILE}`;

/**
 * A part of the site that is ready to be served: what it says of itself and the folder of its built pages.
 */
export interface ReadySitePart {
  readonly pages: string;
  readonly part: SitePart;
}

/**
 * The first file a part's pages were built from that is another one now, given the record its build wrote.
 */
const changedSinceBuilt = Effect.fn('changedSinceBuilt')(function* (root: string, recordFile: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const record = yield* Effect.flatMap(fileSystem.readFileString(recordFile), decodeBuildRecord);

  const folders = yield* Effect.filter(
    record.folders,
    (folder) => {
      return fileSystem.exists(path.join(root, folder));
    },
    {
      concurrency: 1,
    },
  );

  const current = yield* provideBuilt(Digest.layerWebCrypto)(
    hashSources(
      Array.map(folders, (source) => {
        return {
          root,
          source,
        };
      }),
    ),
  );

  return changedSource(record.hashes, current);
});

/**
 * Fails unless nothing else of the site has the path: no project, whether or not it has docs yet, and not the typeface
 * of the root pages.
 */
const checkPathFree = Effect.fn('checkPathFree')(function* (root: string, directory: string, sitePath: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const isProject = yield* fileSystem.exists(path.join(root, 'projects', sitePath));

  if (isProject || sitePath === FONTS_FOLDER) {
    return yield* SitePathTaken.make({
      message: `${directory} asks for the site's /${sitePath}/, which a project or the site itself has: give it another path in ${SITE_PART_FILE}, or the project another name.`,
    });
  }
});

/**
 * The folder of a shared app's built pages, once they are there and built from the files there are.
 */
const builtPages = Effect.fn('builtPages')(function* (root: string, directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const pages = path.join(directory, 'dist', 'pages');
  const recordFile = path.join(directory, 'dist', BUILD_RECORD_FILE);

  const isBuilt = yield* Effect.all([fileSystem.exists(pages), fileSystem.exists(recordFile)], {
    concurrency: 2,
  }).pipe(Effect.map(Boolean.every));

  if (!isBuilt) {
    return yield* SitePartNotReady.make({
      message: `${directory} is a part of the site and is not built (dist/pages, dist/${BUILD_RECORD_FILE}): run npm run build in it.`,
    });
  }

  const changed = yield* changedSinceBuilt(root, recordFile);

  return yield* Option.match(changed, {
    onNone: () => {
      return Effect.succeed(pages);
    },
    onSome: (file) => {
      return Effect.fail(
        SitePartNotReady.make({
          message: `the pages of ${directory} are older than ${file}: run npm run build in it.`,
        }),
      );
    },
  });
});

/**
 * The part the shared app in a folder declares, once its path is free and its pages are ready.
 */
const readyPart = Effect.fn('readyPart')(function* (root: string, directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const part = yield* Effect.flatMap(fileSystem.readFileString(path.join(directory, SITE_PART_FILE)), decodeSitePart);

  yield* checkPathFree(root, directory, part.path);

  const pages = yield* builtPages(root, directory);

  return {
    pages,
    part,
  };
});

/**
 * Fails where two of the parts ask for one path.
 */
const checkPathsDiffer = (parts: readonly ReadySitePart[]) => {
  const paths = Array.map(parts, ({ part }) => {
    return part.path;
  });

  const shared = Array.findFirst(paths, (path, index) => {
    return pipe(paths, Array.take(index), Array.contains(path));
  });

  return Option.match(shared, {
    onNone: Function.constant(Effect.void),
    onSome: (path) => {
      return Effect.fail(
        SitePathTaken.make({
          message: `more than one app asks for the site's /${path}/: give each a path of its own in ${SITE_PART_FILE}.`,
        }),
      );
    },
  });
};

/**
 * The parts of the site beside the projects' docs, sorted by the folder of their app: every shared app with a
 * `site-part.json`. It fails for one that is not built, or built from other files than there are, and for a path that
 * is taken: a part is never left out in silence, since nothing else would say that it is gone from the site.
 */
export const siteParts = Effect.fn('siteParts')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const declarations = yield* fileSystem.glob(SITE_PART_GLOB, {
    root,
  });

  const parts = yield* Effect.forEach(
    Array.sort(declarations, String.Order),
    (declaration) => {
      return readyPart(root, path.join(root, path.dirname(declaration)));
    },
    {
      concurrency: 1,
    },
  );

  yield* checkPathsDiffer(parts);

  return parts;
});
