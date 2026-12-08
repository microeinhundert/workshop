import { Array, Cause, Context, Effect, ErrorReporter, Layer, MutableRef } from 'effect';

/**
 * The causes the recording error reporter has been handed, in the order they arrived.
 */
export type ReportedCauses = MutableRef.MutableRef<readonly Cause.Cause<unknown>[]>;

/**
 * Adds a cause to the record unless the record holds it already: the reporter is handed the same cause once for each error it
 * carries.
 */
const withCause = (cause: Cause.Cause<unknown>) => {
  return (causes: readonly Cause.Cause<unknown>[]) => {
    const isRecorded = Array.some(causes, (recorded) => {
      return recorded === cause;
    });

    if (isRecorded) {
      return causes;
    }

    return Array.append(causes, cause);
  };
};

/**
 * A fresh error reporter layer that records each cause it is handed once, with the causes it recorded: the reporter is called
 * once per error a cause carries, with the same cause each time, so a cause seen before is not recorded again.
 */
export const recordingReporter = Effect.sync(() => {
  const reported: ReportedCauses = MutableRef.make<readonly Cause.Cause<unknown>[]>([]);

  const layer = ErrorReporter.layer([
    ErrorReporter.make(({ cause }) => {
      MutableRef.update(reported, withCause(cause));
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
