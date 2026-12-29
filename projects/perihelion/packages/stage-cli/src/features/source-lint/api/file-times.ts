import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Option } from 'effect';

/**
 * When a file was last written, in milliseconds, none where it is not there.
 */
export const lastWritten = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* absentWhenMissing(fileSystem.stat(file));

  return Option.map(
    Option.flatMap(info, ({ mtime }) => {
      return mtime;
    }),
    (time) => {
      return time.getTime();
    },
  );
});
