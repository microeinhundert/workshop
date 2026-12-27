import { Array, DateTime, Function, Option, pipe, Predicate, String } from 'effect';

import type { ObservedFile } from '#src/features/observe/model/observed-state.ts';
import { lackedFiles } from '#src/features/plan/model/lacked-files.ts';
import type { ReleaseAsset } from '#src/shared/model/github-records.ts';

/**
 * A commit as a person reads it.
 */
export const shortCommit = (commit: string) => {
  return pipe(commit, String.slice(0, 7));
};

/**
 * A time as a person reads it, to the minute.
 */
export const shownTime = (time: DateTime.Utc) => {
  return `${pipe(DateTime.formatIso(time), String.slice(0, 16), String.replace('T', ' '))} UTC`;
};

/**
 * How many of a version's files its draft still lacks.
 */
export const missingWords = (files: readonly ObservedFile[]) => {
  const missing = lackedFiles(files);

  if (Array.isReadonlyArrayEmpty(missing)) {
    return 'no file is missing';
  }

  return `${missing.length} of ${files.length} files ${Predicate.isTupleOf(missing, 1) ? 'is' : 'are'} missing`;
};

/**
 * The digest GitHub recorded of a file, in words.
 */
const digestWords = ({ digest }: ReleaseAsset) => {
  return Option.match(digest, {
    onNone: Function.constant('without a digest'),
    onSome: (recorded) => {
      return `with ${recorded}`;
    },
  });
};

/**
 * The line for a file the draft has already: who attached it and when, and that nothing compared it with what lies on
 * this machine, with the way to put another in its place.
 */
export const keptLine = (asset: ReleaseAsset) => {
  const uploader = Option.getOrElse(asset.uploader, Function.constant('somebody'));

  return `Kept ${asset.name}, which ${uploader} attached on ${shownTime(asset.createdAt)} ${digestWords(asset)}. It was not compared with the build on this machine; to replace it, delete it on the draft's page while no run of the release workflow is in progress, then run the command again.`;
};

/**
 * The line for a file that was attached now.
 */
export const attachedLine = (asset: ReleaseAsset) => {
  return `Attached ${asset.name} ${digestWords(asset)}, as GitHub recorded it.`;
};
