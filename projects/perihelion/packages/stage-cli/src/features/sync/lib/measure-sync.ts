import { Console, Effect, Schema } from 'effect';

import { readRecording } from '#src/features/sync/api/recording.ts';
import { requireHeardClicks } from '#src/features/sync/model/heard-clicks.ts';
import { requireSyncReport, SyncReport } from '#src/features/sync/model/sync-report.ts';

/**
 * Encodes a report as its JSON text, indented by two spaces.
 */
const encodeReport = Schema.encodeEffect(
  Schema.fromJsonString(SyncReport, {
    space: 2,
  }),
);

/**
 * Measures how far light and sound lie apart in a recording of the built-in Show over the click track, and prints it as
 * JSON. Fails with `RecordingUnreadable`, with `FramesTooFew` where its frames are too far apart, with `ClicksUnheard`
 * where the clicks are not heard as they were played, and with `HitsUnseen` where too few hits are seen beside them.
 */
export const measureSync = Effect.fn('measureSync')(function* (file: string) {
  const { frames, sound } = yield* readRecording(file);
  const clicks = yield* Effect.fromResult(requireHeardClicks(sound));
  const report = yield* Effect.fromResult(requireSyncReport(clicks, frames));
  const text = yield* encodeReport(report);

  yield* Console.log(text);
});
