import { Ref, String } from 'effect';

import { Runner } from '#src/shared/api/runner.ts';

/**
 * What a run reported to its runner: its notices, its job outputs by name and its job summary.
 */
export interface RunnerReport {
  readonly notices: readonly string[];
  readonly outputs: { readonly [Name in string]: string };
  readonly summary: string;
}

/**
 * Records a notice in the report, after those before it.
 */
const recordNotice = (report: Ref.Ref<RunnerReport>) => {
  return (message: string) => {
    return Ref.update(report, (current) => {
      return {
        ...current,
        notices: [...current.notices, message],
      };
    });
  };
};

/**
 * A runner over the given state, which records every notice, output and summary a run writes, for the case to read back. The
 * fake world of later scenario tests takes this place.
 */
export const recordedRunner = (report: Ref.Ref<RunnerReport>) => {
  return Runner.of({
    notice: recordNotice(report),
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
  notices: [],
  outputs: {},
  summary: '',
});
