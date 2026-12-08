import { Array, Cause, Context, Effect, ErrorReporter, Layer, MutableRef } from 'effect';

/**
 * The causes the recording error reporter has been handed, in the order they arrived.
 */
export type ReportedCauses = MutableRef.MutableRef<readonly Cause.Cause<unknown>[]>;

/**
 * A fresh error reporter layer that records every cause it is handed, with the causes it recorded.
 */
export const recordingReporter = Effect.sync(() => {
  const reported: ReportedCauses = MutableRef.make<readonly Cause.Cause<unknown>[]>([]);

  const layer = ErrorReporter.layer([
    ErrorReporter.make(({ cause }) => {
      MutableRef.update(reported, Array.append(cause));
    }),
  ]);

  return {
    layer,
    reported,
  };
});

/**
 * The causes the `defectRecording` layer's error reporter has been handed.
 */
export class ReportedDefects extends Context.Service<ReportedDefects, ReportedCauses>()('@microeinhundert/studio-site/tests/helpers/reported-defects/ReportedDefects') {}

/**
 * A layer with a recording error reporter, whose causes the test reads as `ReportedDefects`; a suite built per test gets a fresh
 * record for each test.
 */
export const defectRecording = Layer.unwrap(
  Effect.map(recordingReporter, ({ layer, reported }) => {
    return Layer.merge(layer, Layer.succeed(ReportedDefects, reported));
  }),
);

/**
 * The reported causes that carry a defect.
 */
export const reportedDefectCauses = (reported: ReportedCauses) => {
  return Array.filter(MutableRef.get(reported), Cause.hasDies);
};
