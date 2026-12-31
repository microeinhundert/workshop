import { filesBelow } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Option, Order, Path } from 'effect';
import { Digest } from 'effect/crypto';

import { UploadRefused } from '#src/features/upload/model/upload-failures.ts';
import { uploadProblem } from '#src/features/upload/model/upload.ts';

/**
 * How many files are read at once.
 */
const READS_AT_ONCE = 8;

/**
 * A built file with its size.
 */
const builtFile = Effect.fnUntraced(function* (folder: string, as: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { size } = yield* fileSystem.stat(path.join(folder, as));

  return {
    as,
    size,
  };
});

/**
 * A built file as it is uploaded.
 */
const uploadedFile = Effect.fnUntraced(function* (folder: string, as: string) {
  const digest = yield* Digest.Digest;
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(folder, as);
  const content = yield* fileSystem.readFile(file);
  const sha256 = yield* digest.digestHex(Digest.sha256, content);

  return {
    as,
    path: file,
    sha256,
  };
});

/**
 * Every file of the build, by its served path. Refuses a build that breaks a limit of the upload.
 */
export const filesToUpload = Effect.fn('filesToUpload')(
  function* (folder: string) {
    const found = yield* filesBelow(folder);
    const paths = Array.sort(found, Order.String);

    const built = yield* Effect.forEach(
      paths,
      (as) => {
        return builtFile(folder, as);
      },
      {
        concurrency: READS_AT_ONCE,
      },
    );

    const problem = uploadProblem(built);

    if (Option.isSome(problem)) {
      return yield* UploadRefused.make({
        message: problem.value,
      });
    }

    return yield* Effect.forEach(
      paths,
      (as) => {
        return uploadedFile(folder, as);
      },
      {
        concurrency: READS_AT_ONCE,
      },
    );
  },
  Effect.catchTag('PlatformError', (cause) => {
    return UploadRefused.make({
      cause,
      message: `The build cannot be read: ${cause.message}`,
    });
  }),
);
