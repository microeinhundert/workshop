import { Flag } from 'effect/cli';

/**
 * The results folder of `run` and `report` where `--results` names none, relative to the working directory: apart from
 * `check`'s output folder, which Playwright empties at the start of every run.
 */
const DEFAULT_RESULTS = 'browser-tests-cases';

/**
 * The `--results` flag of a command, with what the command does with the folder.
 */
export const resultsFlag = (description: string) => {
  return Flag.String('results').pipe(Flag.withDefault(DEFAULT_RESULTS), Flag.withDescription(description));
};
