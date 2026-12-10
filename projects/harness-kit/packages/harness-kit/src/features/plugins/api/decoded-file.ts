import { Effect, FileSystem, Function, Option, type Schema } from 'effect';

import { absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';

/**
 * The text of a file decoded, none when the file is missing, cannot be read or is of another shape, as a plugin file
 * the check cannot use reads as absent.
 */
export const readDecoded = Effect.fnUntraced(function* <Decoded>(file: string, decode: (text: string) => Effect.Effect<Decoded, Schema.SchemaError>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* absentWhenUnreadable(fileSystem.readFileString(file));

  return yield* Option.match(text, {
    onNone: Function.constant(Effect.succeedNone),
    onSome: (found) => {
      return Effect.option(decode(found));
    },
  });
});
