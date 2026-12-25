import { Array, Equal, HashMap, HashSet, pipe, Result, String } from 'effect';

import { ContentNotReproducible, ContentNotSaved } from '#src/shared/model/content-failures.ts';
import { counted } from '#src/shared/model/counted.ts';

/**
 * The content digest of every file in a folder, by its path below the folder.
 */
export type ContentDigests = HashMap.HashMap<string, string>;

/**
 * The digests of what a run of the Generator saved into a folder, to set beside a second run's. Fails with
 * `ContentNotSaved`, naming the folder, where it holds no file: two runs that save nothing would compare as the same,
 * though a Generator that saves nothing is broken.
 */
export const requireSavedContent = (folder: string, digests: ContentDigests): Result.Result<ContentDigests, ContentNotSaved> => {
  if (HashMap.isEmpty(digests)) {
    return Result.fail(
      ContentNotSaved.make({
        message: `The Generator saved no file into ${folder} to set beside a second run's: a run that saves nothing would pass as one that saves the same twice, so read the run's log for why it saved nothing.`,
      }),
    );
  }

  return Result.succeed(digests);
};

/**
 * The paths of the files a run's content holds.
 */
const pathsOf = (digests: ContentDigests) => {
  return HashSet.fromIterable(HashMap.keys(digests));
};

/**
 * The files of two runs' content that differ, sorted by path: those whose bytes changed and those only one run has.
 */
const changedFiles = (first: ContentDigests, second: ContentDigests): readonly string[] => {
  return pipe(
    pathsOf(first),
    HashSet.union(pathsOf(second)),
    Array.fromIterable,
    Array.filter((file) => {
      return !Equal.equals(HashMap.get(first, file), HashMap.get(second, file));
    }),
    Array.sort(String.Order),
  );
};

/**
 * The verdict on what two runs of the Generator saved into `Content/`: fails with `ContentNotReproducible`, naming
 * every file whose bytes differ or that only one run saved, and, where the second run saved no file, every file of the
 * first as only the first run's; and with `ContentNotSaved` where neither run saved a file, which would otherwise pass
 * as the same content twice (the command refuses an empty first run before the second with
 * {@link requireSavedContent}, which names the folder). A `ContentNotReproducible` names the folder the first run's
 * content is kept in, to set beside the second's.
 */
export const requireSameContent = (first: ContentDigests, second: ContentDigests, kept: string): Result.Result<void, ContentNotReproducible | ContentNotSaved> => {
  if (HashMap.isEmpty(first) && HashMap.isEmpty(second)) {
    return Result.fail(
      ContentNotSaved.make({
        message: "Neither run of the Generator saved a file of Content/ (ADR 0034): two runs that save nothing would pass as two that save the same, so read the runs' logs for why they saved nothing.",
      }),
    );
  }

  const changed = changedFiles(first, second);

  if (HashMap.isEmpty(second) && Array.isReadonlyArrayNonEmpty(changed)) {
    return Result.fail(
      ContentNotReproducible.make({
        message: `A second run of the Generator saved no file of Content/, where the first saved ${counted(changed.length, 'file')} (ADR 0034): only the first run saved ${Array.join(changed, ', ')}; the first run's Content/ is kept in ${kept}`,
      }),
    );
  }

  if (Array.isReadonlyArrayNonEmpty(changed)) {
    return Result.fail(
      ContentNotReproducible.make({
        message: `A second run of the Generator saved ${counted(changed.length, 'file')} of Content/ otherwise than the first (ADR 0034): ${Array.join(changed, ', ')}; the first run's Content/ is kept in ${kept}`,
      }),
    );
  }

  return Result.void;
};
