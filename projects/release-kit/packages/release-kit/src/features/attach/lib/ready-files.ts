import { Array, ByteSize, Console, DateTime, Effect, Equal, FileSystem, Option, Path, Predicate, Struct } from 'effect';

import { type CheckedOutVersion, workspaceFolder } from '#src/features/attach/lib/checked-out-version.ts';
import { AttachRefused } from '#src/features/attach/model/attach-failures.ts';
import { shownTime } from '#src/features/attach/model/attach-words.ts';
import { type ReleaseFile, withVersion } from '#src/features/config/model/release-files.ts';
import type { BuiltContent, ReadyReleaseFile } from '#src/features/kinds/lib/built-file.ts';
import { builtContent, isPacked, readyReleaseFile, RELEASE_FILE_LIMIT } from '#src/features/kinds/lib/release-file.ts';
import { ReleaseFileRefused } from '#src/features/kinds/model/release-file-failures.ts';
import { type FileGroup, fileGroups } from '#src/features/steps/lib/file-build.ts';
import { BuildScripts } from '#src/shared/api/build-scripts.ts';

/**
 * What a release file is made of, as the configuration writes it, the version filled in.
 */
const sourceWords = (file: ReleaseFile, version: string) => {
  const entries = Array.map(file.pack ?? Array.fromNullishOr(file.file), (entry) => {
    return withVersion(entry, version);
  });

  return Array.join(entries, ', ');
};

/**
 * The step that builds a file anew whose build left an old one where it lies.
 */
const rebuildFix = ({ buildScript }: ReleaseFile) => {
  if (Predicate.isUndefined(buildScript)) {
    return 'Build it again from this checkout, deleting the old one first where the build takes it as up to date, then run the command again.';
  }

  return `\`npm run ${buildScript}\` ran and left it as it was: delete the old one, so that the script writes it anew, then run the command again.`;
};

/**
 * The files of a version to make ready, and when the commit it was released from was committed.
 */
interface UnbuiltFiles {
  readonly checkedOut: CheckedOutVersion;
  readonly committedAt: DateTime.Utc;
  readonly files: readonly ReleaseFile[];
}

/**
 * Refuses a file whose newest content is older than the released commit: it was built from an earlier one.
 */
const freshContent = Effect.fnUntraced(function* ({ checkedOut, committedAt }: UnbuiltFiles, file: ReleaseFile, { written }: BuiltContent) {
  const { version, workspace } = checkedOut;

  const stale = Option.filter(written, (time) => {
    return DateTime.isLessThan(time, committedAt);
  });

  if (Option.isSome(stale)) {
    return yield* AttachRefused.make({
      fix: rebuildFix(file),
      message: `${sourceWords(file, version)}, which ${withVersion(file.name, version)} is made of, was last written on ${shownTime(stale.value)}, before the commit of ${workspace.name} ${version} (${shownTime(committedAt)}), so it was built from something else.`,
    });
  }
});

/**
 * A copy of a file attached as it is, in a temporary folder that is removed with the scope: what is uploaded is then
 * what was checked, though the script of another file, or the person, writes the original anew before or during its
 * upload.
 */
const copied = Effect.fnUntraced(
  function* (ready: ReadyReleaseFile) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    const folder = yield* fileSystem.makeTempDirectoryScoped({
      prefix: 'release-kit-',
    });

    const file = path.join(folder, ready.name);

    yield* fileSystem.copyFile(ready.file, file);

    return Struct.assign(ready, {
      file,
    });
  },
  (copying, { name }) => {
    return Effect.mapError(copying, ({ message }) => {
      return ReleaseFileRefused.make({
        fix: 'Free space on the disk of the temporary folder, or name another folder in `TMPDIR`, and check that this user can read the file, then run the command again.',
        message: `\`${name}\` could not be copied into a temporary folder before its upload: ${message}.`,
      });
    });
  },
);

/**
 * A file attached as it is made ready as a copy ({@link copied}), refused where it is no longer what was checked once
 * it is copied: a build that still writes it leaves a copy of half a file, which GitHub would record as whole.
 */
const readyCopy = Effect.fnUntraced(function* ({ checkedOut }: UnbuiltFiles, file: ReleaseFile, checked: BuiltContent) {
  const { version } = checkedOut;
  const folder = yield* workspaceFolder(checkedOut);
  const ready = yield* Effect.flatMap(readyReleaseFile(folder, file, version), copied);
  const content = yield* builtContent(folder, file, version);

  if (!Equal.equals(content, checked)) {
    return yield* ReleaseFileRefused.make({
      fix: 'See that nothing writes to the file until it is attached, a build that still runs above all, then run the command again.',
      message: `\`${ready.name}\` may not hold what was built: ${sourceWords(file, version)} changed while it was copied.`,
    });
  }

  return ready;
});

/**
 * Makes one built file ready, saying what is packed and what came of it: a large folder takes minutes.
 */
const readyFile = Effect.fnUntraced(function* (unbuilt: UnbuiltFiles, file: ReleaseFile) {
  const { version } = unbuilt.checkedOut;
  const folder = yield* workspaceFolder(unbuilt.checkedOut);
  const content = yield* builtContent(folder, file, version);

  yield* freshContent(unbuilt, file, content);

  if (!isPacked(file)) {
    return yield* readyCopy(unbuilt, file, content);
  }

  yield* Console.log(`Packing ${withVersion(file.name, version)} from ${sourceWords(file, version)}`);

  const ready = yield* readyReleaseFile(folder, file, version);

  yield* Console.log(`Packed ${ByteSize.format(content.size)} into ${ByteSize.format(ready.size)} (limit ${ByteSize.format(RELEASE_FILE_LIMIT)})`);

  return ready;
});

/**
 * Builds a group's files with their script, where they have one, and makes each ready.
 */
const readyGroup = Effect.fnUntraced(function* (unbuilt: UnbuiltFiles, { files, script }: FileGroup) {
  const buildScripts = yield* BuildScripts;
  const folder = yield* workspaceFolder(unbuilt.checkedOut);

  if (Option.isSome(script)) {
    yield* Console.log(`Building with \`npm run ${script.value}\``);
    yield* buildScripts.run(folder, script.value);
  }

  return yield* Effect.forEach(
    files,
    (file) => {
      return readyFile(unbuilt, file);
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * A version's files built, where the configuration names the script that builds them, checked to be no older than the
 * released commit, packed and within GitHub's limit; each lies ready until the scope ends. All of them are ready before
 * the first is attached, so what is refused here leaves the draft as it was.
 */
export const readyFiles = Effect.fn('readyFiles')(function* (unbuilt: UnbuiltFiles) {
  const ready = yield* Effect.forEach(
    fileGroups(unbuilt.files),
    (group) => {
      return readyGroup(unbuilt, group);
    },
    {
      concurrency: 1,
    },
  );

  return Array.flatten(ready);
});
