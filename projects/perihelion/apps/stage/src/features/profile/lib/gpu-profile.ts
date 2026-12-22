import { Console, Effect, FileSystem, Schema } from 'effect';

import { requireCsvProfile } from '#src/features/profile/model/csv-profile.ts';
import { GpuReport, gpuReport } from '#src/features/profile/model/gpu-report.ts';
import { ProfileTooShort, ProfileUnreadable } from '#src/features/profile/model/profile-failures.ts';
import { counted } from '#src/shared/model/counted.ts';

/**
 * Encodes a report as its JSON text, indented by two spaces.
 */
const encodeReport = Schema.encodeEffect(
  Schema.fromJsonString(GpuReport, {
    space: 2,
  }),
);

/**
 * A profile to report on, and how many of its frames must hold the GPU's passes at least.
 */
interface ProfileReading {
  readonly file: string;
  readonly frames: number;
}

/**
 * The profile in a CSV file. Fails with `ProfileUnreadable`, naming the file and the cause, where it cannot be read or
 * is no whole profile of the GPU.
 */
const readProfile = Effect.fnUntraced(function* (file: string) {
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

/**
 * Prints what the frames of a CSV profile the engine wrote with `-csvGpuStats` took, as JSON: for each variant of an
 * alternated run, or for the whole profile, the median frame time, GPU total and time of every pass. Fails with
 * `ProfileUnreadable` where the file is no whole profile of the GPU, and with `ProfileTooShort` where fewer frames than
 * asked for hold the GPU's passes.
 */
export const profileGpu = Effect.fn('profileGpu')(function* ({ file, frames }: ProfileReading) {
  const profile = yield* readProfile(file);
  const report = gpuReport(profile);

  if (report.frames < frames) {
    return yield* ProfileTooShort.make({
      message: `${file} holds the GPU's passes of ${counted(report.frames, 'frame')}, fewer than the ${frames} asked for: profile more frames, since the last two or three of a profile never hold any.`,
    });
  }

  const text = yield* encodeReport(report);

  yield* Console.log(text);
});
