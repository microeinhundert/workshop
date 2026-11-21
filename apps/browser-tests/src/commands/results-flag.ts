import { Flag } from 'effect/cli';

/**
 * Folder of the results unless the caller picks another.
 */
const DEFAULT_RESULTS = 'results';

/**
 * `--results`: the folder of a run's manifest and recordings, described as the command uses it.
 */
export const resultsFlag = (description: string) => {
  return Flag.String('results').pipe(Flag.withDescription(description), Flag.withDefault(DEFAULT_RESULTS));
};
