import { type ByteSize, DateTime, Effect, type FileSystem, Option, type PlatformError, Predicate } from 'effect';

import type { ReleaseFile } from '#src/features/config/model/release-files.ts';
import { ReleaseFileRefused } from '#src/features/kinds/model/release-file-failures.ts';

/**
 * A release file fit to be attached: its name at the version, the absolute path of its bytes, and their size.
 */
export interface ReadyReleaseFile {
  readonly file: string;
  readonly name: string;
  readonly size: ByteSize.ByteSize;
}

/**
 * What a release file is made of as it lies in the workspace: its bytes in all, and when the newest of it was last
 * written, none where the disk keeps no such time.
 */
export interface BuiltContent {
  readonly size: ByteSize.ByteSize;
  readonly written: Option.Option<DateTime.Utc>;
}

/**
 * When a file or link was last written.
 */
export const writtenAt = ({ mtime }: FileSystem.File.Info): BuiltContent['written'] => {
  return Option.flatMap(mtime, DateTime.make);
};

/**
 * A release file to make ready: the absolute folder of its workspace, its configuration, its name at the version, and
 * the version.
 */
export interface UnreadyReleaseFile<File extends ReleaseFile> {
  readonly file: File;
  readonly folder: string;
  readonly name: string;
  readonly version: string;
}

/**
 * The step that brings back what a build was to write.
 */
export const buildFix = (file: ReleaseFile) => {
  if (Predicate.isUndefined(file.buildScript)) {
    return 'Build it first, or correct the path in the configuration, then run release-kit again.';
  }

  return `Correct the \`${file.buildScript}\` script (\`npm run ${file.buildScript}\`) so that it writes it, or the path in the configuration, then run release-kit again.`;
};

/**
 * What a read of a path of the configuration finds there (`stat`, or `lstat` for a link itself), failing with the
 * given words and the step that builds it where nothing is.
 */
export const foundAt = (file: ReleaseFile, source: string, missing: string) => {
  return Effect.mapError((error: PlatformError.PlatformError) => {
    // A path that goes through a file fails as a bad resource: nothing is there either.
    if (Predicate.isTagged(error.reason, 'NotFound') || Predicate.isTagged(error.reason, 'BadResource')) {
      return ReleaseFileRefused.make({
        fix: buildFix(file),
        message: missing,
      });
    }

    return ReleaseFileRefused.make({
      fix: 'Check that this user can read it, then run release-kit again.',
      message: `${source} could not be read: ${error.message}.`,
    });
  });
};
