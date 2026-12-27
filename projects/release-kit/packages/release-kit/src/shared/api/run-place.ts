import { Effect, Option, String } from 'effect';

import { optionalVariable } from '#src/shared/api/environment-variable.ts';

/**
 * Where release-kit runs: a GitHub Actions job (`GITHUB_ACTIONS=true`) or a person's machine. A failure's fix hangs on
 * it: a job is rerun and has a workflow to set up, a person runs the command again.
 */
export type RunPlace = 'job' | 'machine';

/**
 * Where release-kit runs, as a service's `make` reads it.
 */
export const setRunPlace = Effect.map(optionalVariable('GITHUB_ACTIONS'), (actions): RunPlace => {
  if (Option.contains(actions, 'true')) {
    return 'job';
  }

  return 'machine';
});

/**
 * {@link setRunPlace} read where a command runs: only a broken provider fails it, as a defect.
 */
export const readRunPlace = Effect.orDie(setRunPlace);

/**
 * The step that runs again what failed, as it reads inside a sentence.
 */
export const rerunWords = (place: RunPlace) => {
  if (place !== 'machine') {
    return 'rerun the job';
  }

  return 'run the command again';
};

/**
 * {@link rerunWords} at the start of a sentence.
 */
export const rerunSentence = (place: RunPlace) => {
  return String.capitalize(rerunWords(place));
};
