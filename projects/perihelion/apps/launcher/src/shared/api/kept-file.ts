import { absentWhenMissing, writeFileAtomic } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Option, Path, Schema } from 'effect';

import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * The path of a file in the Launcher's folder.
 */
const pathOf = Effect.fnUntraced(function* (name: string) {
  const path = yield* Path.Path;
  const launcherFolder = yield* LauncherFolder;

  return path.join(launcherFolder, name);
});

/**
 * The text of a file in the Launcher's folder, none where there is no such file.
 */
const readText = Effect.fnUntraced(function* (name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* pathOf(name);

  return yield* absentWhenMissing(fileSystem.readFileString(file));
});

/**
 * Writes a file in the Launcher's folder, which it makes where nobody has yet.
 */
const writeText = Effect.fnUntraced(function* (name: string, text: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const launcherFolder = yield* LauncherFolder;
  const file = yield* pathOf(name);

  yield* fileSystem.makeDirectory(launcherFolder, {
    recursive: true,
  });
  yield* writeFileAtomic(file, text);
});

/**
 * Removes a file of the Launcher's folder, where it is there.
 */
const remove = Effect.fnUntraced(function* (name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* pathOf(name);

  yield* fileSystem.remove(file, {
    force: true,
  });
});

/**
 * A small file in the Launcher's folder, by its name, which keeps a choice of the person's from one run to the next.
 */
export const keptFile = <Kept, Encoded>(name: string, schema: Schema.Codec<Kept, Encoded>) => {
  const text = Schema.fromJsonString(schema);
  const decodeKept = Schema.decodeEffect(text);
  const encodeKept = Schema.encodeEffect(text);

  return {
    /**
     * Forgets what was kept.
     */
    forget: remove(name),
    /**
     * What was kept, none where nothing was. A file that cannot be read counts as that too, and is logged.
     */
    read: Effect.gen(function* () {
      const kept = yield* readText(name);

      return yield* Effect.transposeOption(Option.map(kept, decodeKept));
    }).pipe(
      Effect.catch(({ _tag }) => {
        return Effect.logWarning('kept_file_unreadable').pipe(
          Effect.annotateLogs({
            file: name,
            reason: _tag,
          }),
          Effect.as(Option.none<Kept>()),
        );
      }),
    ),
    /**
     * Keeps this from now on.
     */
    write: (kept: Kept) => {
      return Effect.flatMap(encodeKept(kept), (encoded) => {
        return writeText(name, encoded);
      });
    },
  };
};
