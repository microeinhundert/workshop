import { Effect, FileSystem } from 'effect';

import { requireCsvProfile, requireFrameTimes } from '#src/features/profile/model/csv-profile.ts';
import { ProfileUnreadable } from '#src/features/profile/model/profile-failures.ts';

/**
 * The text of a CSV file. Fails with `ProfileUnreadable`, naming the file and the cause, where it cannot be read.
 */
const profileText = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* fileSystem.readFileString(file).pipe(
    Effect.mapError((cause) => {
      return ProfileUnreadable.make({
        message: `${file} could not be read: ${cause.message}`,
      });
    }),
  );
});

/**
 * The profile in a CSV file. Fails with `ProfileUnreadable`, naming the file
 * and the cause, where it cannot be read or is no whole profile of the GPU.
 */
export const readProfile = Effect.fn('readProfile')(function* (file: string) {
  const text = yield* profileText(file);

  return yield* Effect.fromResult(requireCsvProfile(file, text));
});

/**
 * The time of each frame of the profile in a CSV file. Fails with `ProfileUnreadable`,
 * naming the file and the cause, where it cannot be read or is no whole profile.
 */
export const readFrameTimes = Effect.fn('readFrameTimes')(function* (file: string) {
  const text = yield* profileText(file);

  return yield* Effect.fromResult(requireFrameTimes(file, text));
});
