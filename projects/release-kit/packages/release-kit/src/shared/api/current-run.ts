import { Effect, Function, Option } from 'effect';

import { readOptionalVariable } from '#src/shared/api/environment-variable.ts';

/**
 * The id of the workflow run release-kit runs in, `GITHUB_RUN_ID`, which GitHub Actions sets in every job and keeps
 * across a rerun of the run; `local` for a maintainer's command on their own machine, where it is unset or empty.
 */
export const currentRun = Effect.map(readOptionalVariable('GITHUB_RUN_ID'), Option.getOrElse(Function.constant('local')));
