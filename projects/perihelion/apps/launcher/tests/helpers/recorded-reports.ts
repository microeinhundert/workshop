import { Array, Effect, Function, Layer, Ref, Stream } from 'effect';

import { ChoiceNotKept } from '#src/features/reports/model/reports-failures.ts';
import { Reports } from '#src/features/reports/model/reports.ts';

/**
 * What the recorded reports are: where they write down what they were told, and whether a choice can be kept.
 */
interface RecordedReports {
  readonly calls: Ref.Ref<readonly string[]>;
  readonly isRefusing?: boolean;
}

/**
 * Reports nobody was asked about, which only write down what they are told.
 */
export const recordedReportsLayer = ({ calls, isRefusing = false }: RecordedReports) => {
  /**
   * Writes a call down.
   */
  const record = (call: string) => {
    return Ref.update(calls, Array.append(call));
  };

  return Layer.succeed(
    Reports,
    Reports.of({
      changes: Stream.succeed('unasked'),
      choose: (areSent) => {
        if (isRefusing) {
          return Effect.failSync(() => {
            return ChoiceNotKept.make({
              cause: new Error('a disk is full'),
            });
          });
        }

        return record(`reports sent: ${areSent}`);
      },
      reportCause: Function.constant(Effect.void),
      reportPageFault: ({ message, name }) => {
        return record(`page fault: ${name}: ${message}`);
      },
      stageVariables: Function.constant(Effect.succeed({})),
    }),
  );
};

/**
 * Reports of which no test reads what they were told.
 */
export const stillReportsLayer = Layer.unwrap(
  Effect.map(Ref.make<readonly string[]>([]), (calls) => {
    return recordedReportsLayer({
      calls,
    });
  }),
);
