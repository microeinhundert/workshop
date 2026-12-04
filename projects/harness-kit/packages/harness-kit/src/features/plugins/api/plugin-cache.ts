import { Array, Effect, FileSystem, Function, Option, Path } from 'effect';

import { pluginVersion } from '#src/features/plugins/model/plugin-version.ts';
import { absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';

/**
 * The marker Claude Code leaves in the version folder of a plugin it no longer keeps.
 */
const ORPHAN_MARKER = '.orphaned_at';

/**
 * The plain versions among the folders of a plugin in the cache, without the folders that hold an orphan marker; none
 * when the cache folder cannot be read.
 */
export const cachedVersions = Effect.fn('cachedVersions')(function* (cacheFolder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const names = yield* absentWhenUnreadable(fileSystem.readDirectory(cacheFolder));
  const folders = Option.getOrElse(names, Function.constant(Array.empty<string>()));
  const versions = Array.getSomes(Array.map(folders, pluginVersion));

  return yield* Effect.filter(
    versions,
    (version) => {
      return Effect.map(absentWhenUnreadable(fileSystem.stat(path.join(cacheFolder, version, ORPHAN_MARKER))), Option.isNone);
    },
    {
      concurrency: 1,
    },
  );
});
