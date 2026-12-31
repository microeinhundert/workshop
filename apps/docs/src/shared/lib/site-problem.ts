import { Effect, FileSystem, Option, Path } from 'effect';

import { changedSinceBuild } from '#src/shared/lib/site-hashes.ts';
import { BASE_PATH_FILE, BUILT_SITE, INDEX_FILE, SOURCE_HASHES_FILE } from '#src/shared/model/site-sources.ts';

/**
 * What the built site in the given folder lacks: the folder itself,
 * its index page, or the record of its sources; none for a whole one.
 */
const missingPart = Effect.fn('missingPart')(function* (folder: string, recordFile: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  if (!(yield* fileSystem.exists(folder))) {
    return Option.some(`${folder} is missing`);
  }

  if (!(yield* fileSystem.exists(path.join(folder, INDEX_FILE)))) {
    return Option.some(`${folder} has no index page, as a build that broke off or one that still runs leaves it`);
  }

  if (!(yield* fileSystem.exists(recordFile))) {
    return Option.some(`${folder} records no hashes of the files it is built from (${SOURCE_HASHES_FILE} is missing beside it, as in a build of before the record or a partial \`dist/\`)`);
  }

  return Option.none();
});

/**
 * What the site in the given folder, whose build recorded its base path in the given
 * file, says of another base path than the given one; none where it was built for that.
 */
const otherBasePath = Effect.fn('otherBasePath')(function* (folder: string, basePathFile: string, basePath: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  if (!(yield* fileSystem.exists(basePathFile))) {
    return Option.some(`${folder} records no base path (${BASE_PATH_FILE} is missing beside it, as in a build of before the record)`);
  }

  const built = yield* fileSystem.readFileString(basePathFile);

  if (built === basePath) {
    return Option.none();
  }

  return Option.some(`${folder} is built for the base path \`${built}\` and not for \`${basePath}\``);
});

/**
 * What makes the site in the given folder no site for the given base path, whatever its
 * sources: a part it lacks ({@link missingPart}) or the links of another base path.
 */
const unfitSite = Effect.fn('unfitSite')(function* (folder: string, recordFile: string, basePath: string) {
  const path = yield* Path.Path;
  const missing = yield* missingPart(folder, recordFile);

  if (Option.isSome(missing)) {
    return missing;
  }

  return yield* otherBasePath(folder, path.join(path.dirname(folder), BASE_PATH_FILE), basePath);
});

/**
 * What is wrong with the built site of the docs app at the given folder, as the start of a sentence
 * that names the site's folder; none for a site built for the given base path from the sources as they
 * are now. A site is wrong when a part of it is missing, when its links are those of another base
 * path, and when the content of a file it is built from, the app's or the shell's, is not what the
 * build recorded. The times of the files are no measure: a checkout and a cache restore set them anew.
 */
export const siteProblem = Effect.fn('siteProblem')(function* (app: string, basePath: string) {
  const path = yield* Path.Path;
  const folder = path.join(app, BUILT_SITE);
  const recordFile = path.join(path.dirname(folder), SOURCE_HASHES_FILE);
  const unfit = yield* unfitSite(folder, recordFile, basePath);

  if (Option.isSome(unfit)) {
    return unfit;
  }

  const changed = yield* changedSinceBuild(recordFile, app);

  return Option.map(changed, (file) => {
    return `${folder} is older than the files it is built from (${file} differs from the build)`;
  });
});
