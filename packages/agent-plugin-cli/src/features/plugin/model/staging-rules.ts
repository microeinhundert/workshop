import { Array, Option, Result } from 'effect';

import type { FileEntry, PackageEntry, PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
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
 * The files a release is made of: every regular file a platform packages, in path order. A package that holds a
 * symbolic link or a special file is refused, whatever the platform does with links: the release must not depend on
 * what lies outside the plugin.
 */
export const requireStagedFiles = (snapshot: PluginSnapshot): Result.Result<readonly FileEntry[], ValidationFailed> => {
  const unstageable = Array.findFirst(snapshot.entries, (entry) => {
    return entry.type === 'symlink' || entry.type === 'other';
  });

  if (Option.isSome(unstageable)) {
    return Result.fail(validationFailed(unstageableMessage(unstageable.value)));
  }

  return Result.succeed(Array.filter(snapshot.entries, isFile));
};
