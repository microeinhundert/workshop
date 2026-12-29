import { Array, Option, pipe, Result, Schema, SchemaTransformation, String, Tuple } from 'effect';

import { CaptureRecordUnreadable } from '#src/features/captures/model/capture-failures.ts';

/**
 * The stage's line for a size its view renders at, after the time and frame the engine puts first
 * (`Private/Capture/RenderedSize.cpp`): `LogPerihelionStage: Display: The view renders at <width>x<height> and is
 * upscaled to <width>x<height>.`, logged once for each size the view renders at in a game run.
 */
const RenderedSizeLine = Schema.String.pipe(
  Schema.decodeTo(Schema.TemplateLiteralParser([Schema.String, 'LogPerihelionStage: Display: The view renders at ', Schema.Int, 'x', Schema.Int, ' and is upscaled to ', Schema.Int, 'x', Schema.Int, '.']), SchemaTransformation.passthroughSupertype()),
);

/**
 * Reads a line as the stage's line for a size its view renders at, none where it is not that line.
 */
const decodeRenderedSizeLine = Schema.decodeOption(RenderedSizeLine);

/**
 * The internal resolution of a capture's frame, `[width, height]`: the size the stage's view rendered at before the
 * upscaler, the last its run's log names, since the frame is taken once the image has settled. Fails with
 * `CaptureRecordUnreadable`, naming the record, where the log names none.
 */
export const requireInternalResolution = (logged: string, record: string): Result.Result<readonly [number, number], CaptureRecordUnreadable> => {
  return pipe(
    Array.findLast(String.split(logged, '\n'), (line) => {
      return decodeRenderedSizeLine(line);
    }),
    Option.map((parts) => {
      return Tuple.make(Tuple.get(parts, 2), Tuple.get(parts, 4));
    }),
    Result.fromOption(() => {
      return CaptureRecordUnreadable.make({
        message: `The capture's record ${record} could not be given the internal resolution: the run's log names no size the stage's view rendered at ("The view renders at <width>x<height>").`,
      });
    }),
  );
};
