import { causeProblem } from '@microeinhundert/kit-foundation';
import { Console, Effect, FileSystem, Path, Schema } from 'effect';

import { type UnresolvedEntry, UnresolvedEntrySchema } from '#src/features/hook/model/unresolved-commands.ts';

/**
 * Encodes a log entry as one line of JSON.
 */
const encodeEntry = Schema.encodeEffect(Schema.fromJsonString(UnresolvedEntrySchema));

/**
 * The recorder of the log at the given absolute path: it appends each entry as one JSON line, creating the folder it
 * lies in, and never rotates the file. A write that fails is reported on standard error and as `unresolved_log_failed`
 * in the debug log, and changes nothing, so the answer of the hook call stands.
 */
export const appendUnresolved = (file: string) => {
  return Effect.fnUntraced(
    function* (entry: UnresolvedEntry) {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      yield* fileSystem.makeDirectory(path.dirname(file), {
        recursive: true,
      });

      const line = yield* encodeEntry(entry);

      yield* fileSystem.writeFileString(file, `${line}\n`, {
        flag: 'a',
      });
    },
    Effect.catch((error) => {
      return Effect.andThen(
        Console.error(`harness-kit could not write the log of unresolved commands ${file}: ${error.message}`),
        Effect.logWarning('unresolved_log_failed').pipe(
          Effect.annotateLogs({
            file,
            problem: causeProblem(error),
          }),
        ),
      );
    }),
  );
};
