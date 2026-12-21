import { Array, Effect, FileSystem, Record, Schema, Tuple } from 'effect';

import { CaptureRecordUnreadable } from '#src/shared/model/capture-failures.ts';
import type { ConsoleSetting } from '#src/shared/model/console-setting.ts';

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
 * Adds to the record of a capture the console variables its command line set, so that a frame says what it was taken
 * with. Fails with `CaptureRecordUnreadable`, naming the record, where it cannot be read as a JSON object or written
 * back.
 */
export const recordSettings = Effect.fn('recordSettings')(function* (record: string, settings: readonly ConsoleSetting[]) {
  const fileSystem = yield* FileSystem.FileSystem;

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
      [SET_CVARS]: set,
    });

    yield* fileSystem.writeFileString(record, recorded);
  }).pipe(
    Effect.mapError((cause) => {
      return CaptureRecordUnreadable.make({
        message: `The capture's record ${record} could not be extended with the console variables it set: ${cause.message}`,
      });
    }),
  );
});
