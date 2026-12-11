import { Array, Effect, pipe, Schema } from 'effect';

import { checkConstructor } from '#src/features/config/model/check-constructor.ts';

/**
 * The options of the stand-in constructor: the files a repository must not track, none by default.
 */
const ForbiddenFilesSchema = Schema.Struct({
  files: Schema.Array(Schema.String).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
});

/**
 * A constructor the tests configure, which is none of the package's: its Check reports every tracked file its options
 * forbid, and an entry that extends another may forbid more files but not fewer.
 */
export const FORBIDDEN_FILE = checkConstructor({
  loosenings: (central, local) => {
    return Array.map(Array.difference(central.files, local.files), (file) => {
      return `allows ${file} again`;
    });
  },
  make: (options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return pipe(
          Array.intersection(context.trackedPaths, options.files),
          Array.map((file) => {
            return {
              fix: `Delete ${file}.`,
              message: `${file} is tracked, but the repository must not hold it.`,
              subject: file,
            };
          }),
          Effect.succeed,
        );
      },
    };
  },
  name: 'forbidden-file',
  options: ForbiddenFilesSchema,
});
