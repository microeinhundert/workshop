import { Config, Effect, Function, Option, pipe, String } from 'effect';

/**
 * The id of the workflow run release-kit runs in, `GITHUB_RUN_ID`, which GitHub Actions sets in every job and keeps
 * across a rerun of the run; `local` for a maintainer's command on their own machine, where it is unset or empty.
 */
export const currentRun = Config.option(Config.String('GITHUB_RUN_ID')).pipe(
  Effect.map((run) => {
    return pipe(run, Option.filter(String.isNonEmpty), Option.getOrElse(Function.constant('local')));
  }),
  // An optional string read from the environment has no value it refuses; only a broken provider fails it.
  Effect.orDie,
);
