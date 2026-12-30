import { Array, Effect, FileSystem, Record, Schema, Tuple } from 'effect';

import { CaptureRecordUnreadable } from '#src/features/captures/model/capture-failures.ts';
import { requireInternalResolution } from '#src/features/captures/model/internal-resolution.ts';
import type { ConsoleSetting } from '#src/features/placement/model/console-setting.ts';

/**
 * The record the engine's agent capture writes beside a frame (`<name>.json`): a JSON object of the frame's size, the
 * renderer, a few console variables, the camera and the build, whose keys the stage keeps as they are.
 */
const CaptureRecord = Schema.fromJsonString(Schema.JsonObject);

/**
 * Reads a capture's record.
 */
const decodeRecord = Schema.decodeEffect(CaptureRecord);

/**
 * Writes a capture's record.
 */
const encodeRecord = Schema.encodeEffect(CaptureRecord);

/**
 * The key of a capture's record that holds the console variables its command line set (`--set`, and
 * `--screen-percentage` as `r.ScreenPercentage`), each by its name to its value as given, an empty object where it set
 * none; beside the engine's own `cvars`, which reads back a fixed few whatever was set.
 */
const SET_CVARS = 'set_cvars';

/**
 * The key of a capture's record that holds the frame's internal resolution, `[width, height]`:
 * the size the stage's view rendered at before the upscaler brought it to `back_buffer`, which
 * `cvars`' `r.ScreenPercentage` of 0 (the engine's "decide by the display") does not say.
 */
const INTERNAL_RESOLUTION = 'internal_resolution';

/**
 * The key of a capture's record that holds where and when it was taken, each value as the flag of its name takes it
 * (`takenAt`), so that the frame can be taken again; beside the engine's own `camera`, which gives a place in
 * the engine's units and neither the View nor the second of the Show.
 */
const TAKEN = 'taken';

/**
 * The key of a capture's record that holds the bodies of the requests the
 * stage was sent before the frame, in their order, an empty list where none was.
 */
const REQUESTS = 'requests';

/**
 * What a capture's record says beside what the engine writes: the requests sent
 * before it, the console variables its run set, and where and when it was taken.
 */
interface CaptureCircumstances {
  readonly requests: readonly Schema.JsonObject[];
  readonly settings: readonly ConsoleSetting[];
  readonly taken: Schema.JsonObject;
}

/**
 * Adds to the record of a capture where and when it was taken, the requests sent before it, the console variables its
 * command line set and the internal resolution its run's log names. Fails with `CaptureRecordUnreadable`, naming the
 * record, where it cannot be read as a JSON object or written back, or where the log names no internal resolution.
 */
export const completeRecord = Effect.fn('completeRecord')(function* (record: string, { requests, settings, taken }: CaptureCircumstances, logged: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const internalResolution = yield* Effect.fromResult(requireInternalResolution(logged, record));

  const set = Record.fromEntries(
    Array.map(settings, ({ name, value }) => {
      return Tuple.make(name, value);
    }),
  );

  yield* Effect.gen(function* () {
    const text = yield* fileSystem.readFileString(record);
    const fields = yield* decodeRecord(text);

    const recorded = yield* encodeRecord({
      ...fields,
      [INTERNAL_RESOLUTION]: internalResolution,
      [REQUESTS]: requests,
      [SET_CVARS]: set,
      [TAKEN]: taken,
    });

    yield* fileSystem.writeFileString(record, recorded);
  }).pipe(
    Effect.mapError((cause) => {
      return CaptureRecordUnreadable.make({
        message: `The capture's record ${record} could not be extended with where, when and with which console variables it was taken: ${cause.message}`,
      });
    }),
  );
});
