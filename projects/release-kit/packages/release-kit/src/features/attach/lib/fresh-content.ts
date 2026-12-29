import { Array, type DateTime, Effect, FileSystem, HashSet, Option, Path, pipe, Predicate, String } from 'effect';

import type { CheckedOutVersion } from '#src/features/attach/lib/checked-out-version.ts';
import { AttachRefused } from '#src/features/attach/model/attach-failures.ts';
import { shownTime } from '#src/features/attach/model/attach-report.ts';
import { staleEntry } from '#src/features/attach/model/stale-entry.ts';
import { type ReleaseFile, withVersion } from '#src/features/config/model/release-files.ts';
import type { BuiltContent } from '#src/features/kinds/model/built-content.ts';
import { ReleaseFileRefused } from '#src/features/kinds/model/release-file-failures.ts';
import { Git } from '#src/shared/api/git.ts';

/**
 * The files that need no proof of when they were built, by their absolute paths, reached through no link: git tracks
 * them and they are as the released commit has them, whatever time the checkout gave them. The letters of a name are
 * composed as git's are, since macOS may give a file's name with an accent apart from its letter.
 */
export const provenFiles = Effect.fn('provenFiles')(function* ({ root }: CheckedOutVersion) {
  const fileSystem = yield* FileSystem.FileSystem;
  const git = yield* Git;
  const path = yield* Path.Path;

  const unchanged = yield* git.unchangedFiles(root);

  const real = yield* Effect.mapError(fileSystem.realPath(root), ({ message }) => {
    return ReleaseFileRefused.make({
      fix: 'Check that this user can read it, then run release-kit again.',
      message: `The checkout ${root} could not be read: ${message}.`,
    });
  });

  return HashSet.fromIterable(
    Array.map(unchanged, (file) => {
      return pipe(path.join(real, file), String.normalize('NFC'));
    }),
  );
});

/**
 * The step that builds a file anew whose build left an old one where it lies.
 */
const rebuildFix = ({ buildScript }: ReleaseFile) => {
  if (Predicate.isUndefined(buildScript)) {
    return 'Build it again from this checkout, deleting the old one first where the build takes it as up to date, then run the command again. A file a build copies with the time it had needs the current one (`touch`).';
  }

  return `\`npm run ${buildScript}\` ran and left it as it was: delete the old one, so that the script writes it anew, then run the command again. A file the script copies with the time it had needs the current one (\`touch\`).`;
};

/**
 * A built release file of a version, and what tells whether it was built from the version's commit.
 */
interface BuiltFile {
  readonly checkedOut: CheckedOutVersion;
  readonly committedAt: DateTime.Utc;
  readonly content: BuiltContent;
  readonly file: ReleaseFile;
  /**
   * The files that need no proof ({@link provenFiles}).
   */
  readonly proven: HashSet.HashSet<string>;
}

/**
 * Refuses a file made of an entry that is older than the released
 * commit ({@link staleEntry}): it was built from an earlier one.
 */
export const freshContent = Effect.fnUntraced(function* ({ checkedOut, committedAt, content, file, proven }: BuiltFile) {
  const { version, workspace } = checkedOut;
  const stale = staleEntry(content.entries, proven, committedAt);

  if (Option.isSome(stale)) {
    const { shown, written } = stale.value;

    return yield* AttachRefused.make({
      fix: rebuildFix(file),
      message: `${shown}, which ${withVersion(file.name, version)} is made of, was last written on ${shownTime(written)}, before the commit of ${workspace.name} ${version} (${shownTime(committedAt)}), so it was built from something else.`,
    });
  }
});
