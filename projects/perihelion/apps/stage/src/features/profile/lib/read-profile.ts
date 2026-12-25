import { Effect, FileSystem } from 'effect';

import { requireCsvProfile } from '#src/features/profile/model/csv-profile.ts';
import { ProfileUnreadable } from '#src/features/profile/model/profile-failures.ts';

/**
 * The profile in a CSV file. Fails with `ProfileUnreadable`, naming the file and the cause, where it cannot be read or
 * is no whole profile of the GPU.
 */
export const readProfile = Effect.fn('readProfile')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const text = yield* fileSystem.readFileString(file).pipe(
    Effect.mapError((cause) => {
      return ProfileUnreadable.make({
        message: `${file} could not be read: ${cause.message}`,
      });
    }),
  );

  return yield* Effect.fromResult(requireCsvProfile(file, text));
});
