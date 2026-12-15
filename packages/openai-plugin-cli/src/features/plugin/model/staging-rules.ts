import { Array, Option, Result } from 'effect';

import { CODEX_MANIFEST, PORTABLE_MANIFEST } from '#src/features/plugin/model/plugin-manifest.ts';
import { fileAt, type FileEntry, type PackageEntry, type PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type ValidationFailed, validationFailed } from '#src/shared/model/validation-failures.ts';

/**
 * Whether a package entry is a regular file with bytes.
 */
const isFile = (entry: PackageEntry): entry is FileEntry => {
  return entry.type === 'file';
};

/**
 * Why an entry cannot be staged: a symbolic link would ship what lies outside the plugin, a special file has no bytes
 * to copy.
 */
const unstageableMessage = (entry: PackageEntry) => {
  if (entry.type !== 'symlink') {
    return `The plugin must hold only files and folders: ${entry.path}`;
  }

  return `The plugin must not contain symbolic links: ${entry.path}`;
};

/**
 * The files a release is made of: every regular file of the package, in path order. A package that holds a symbolic
 * link or a special file, or no manifest to be read from, is refused.
 */
export const requireStagedFiles = (snapshot: PluginSnapshot): Result.Result<readonly FileEntry[], ValidationFailed> => {
  const unstageable = Array.findFirst(snapshot.entries, (entry) => {
    return entry.type === 'symlink' || entry.type === 'other';
  });

  if (Option.isSome(unstageable)) {
    return Result.fail(validationFailed(unstageableMessage(unstageable.value)));
  }

  if (
    Option.isNone(
      Option.orElse(fileAt(snapshot, PORTABLE_MANIFEST), () => {
        return fileAt(snapshot, CODEX_MANIFEST);
      }),
    )
  ) {
    return Result.fail(validationFailed(`The plugin must hold ${PORTABLE_MANIFEST} or ${CODEX_MANIFEST}`));
  }

  return Result.succeed(Array.filter(snapshot.entries, isFile));
};
