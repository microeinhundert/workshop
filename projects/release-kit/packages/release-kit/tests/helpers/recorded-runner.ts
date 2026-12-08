import { Ref, String } from 'effect';

import { Runner } from '#src/shared/api/runner.ts';

/**
 * What a run reported to its runner: its job outputs by name and its job summary.
 */
export interface RunnerReport {
  readonly outputs: { readonly [Name in string]: string };
  readonly summary: string;
}

/**
 * A runner over the given state, which records every output and summary a run writes, for the case to read back. The
 * fake world of later scenario tests takes this place.
 */
export const recordedRunner = (report: Ref.Ref<RunnerReport>) => {
  return Runner.of({
    output: (name, value) => {
      return Ref.update(report, (current) => {
        return {
          ...current,
          outputs: {
            ...current.outputs,
            [name]: value,
          },
        };
      });
    },
    summary: (markdown) => {
      return Ref.update(report, (current) => {
        return {
          ...current,
          summary: String.concat(current.summary, markdown),
        };
      });
    },
  });
};

/**
 * A fresh, empty runner report.
 */
export const emptyReport = Ref.make<RunnerReport>({
  outputs: {},
  summary: '',
});
