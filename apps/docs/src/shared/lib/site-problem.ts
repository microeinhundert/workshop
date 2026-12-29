import { Effect, FileSystem, Option, Path } from 'effect';

import { changedSinceBuild } from '#src/shared/lib/site-hashes.ts';
import { BUILT_SITE, INDEX_FILE, SOURCE_HASHES_FILE } from '#src/shared/model/site-sources.ts';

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
 * What is wrong with the built site of the docs app at the given folder, as the start of a sentence that names the
 * site's folder; none for a site built from the sources as they are now. A site is wrong when a part of it is missing,
 * and when the content of a file it is built from, the app's or the shell's, is not what the build recorded. The times
 * of the files are no measure: a checkout and a cache restore set them anew.
 */
export const siteProblem = Effect.fn('siteProblem')(function* (app: string) {
  const path = yield* Path.Path;
  const folder = path.join(app, BUILT_SITE);
  const recordFile = path.join(path.dirname(folder), SOURCE_HASHES_FILE);
  const missing = yield* missingPart(folder, recordFile);

  if (Option.isSome(missing)) {
    return missing;
  }

  const changed = yield* changedSinceBuild(recordFile, app);

  return Option.map(changed, (file) => {
    return `${folder} is older than the files it is built from (${file} differs from the build)`;
  });
});
