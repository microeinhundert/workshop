import { Console, Effect, FileSystem, Schema } from 'effect';

import { loggedPictures } from '#src/features/sync/model/logged-pictures.ts';
import { PictureReport, requirePictureReport } from '#src/features/sync/model/picture-report.ts';
import { HitsUnlogged } from '#src/features/sync/model/sync-failures.ts';

/**
 * Encodes a report as its JSON text, indented by two spaces.
 */
const encodeReport = Schema.encodeEffect(
  Schema.fromJsonString(PictureReport, {
    space: 2,
  }),
);

/**
 * Prints as JSON how long after its sound the picture of each strobe hit was done, from the log of a stage that wrote
 * its pictures. Fails with `HitsUnlogged` where the log cannot be read or holds no hit.
 */
export const reportPictures = Effect.fn('reportPictures')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const log = yield* fileSystem.readFileString(file).pipe(
    Effect.mapError((cause) => {
      return HitsUnlogged.make({
        message: `${file} could not be read: ${cause.message}`,
      });
    }),
  );

  const report = yield* Effect.fromResult(requirePictureReport(loggedPictures(log)));
  const text = yield* encodeReport(report);

  yield* Console.log(text);
});
