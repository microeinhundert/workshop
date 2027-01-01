import { Config, Effect, Path } from 'effect';

import { CommandRefused } from '#src/shared/model/command-failures.ts';

/**
 * The folder below the home folder: outside the repository, which is public.
 */
const FOLDER = '.config/owner-dashboard';

/**
 * Where this machine keeps what it knows of the Dashboard.
 */
export const dashboardFolder = Effect.gen(function* () {
  const path = yield* Path.Path;
  const home = yield* Config.String('HOME');

  return path.join(home, FOLDER);
}).pipe(
  Effect.mapError((cause) => {
    return CommandRefused.make({
      cause,
      message: 'The variable HOME is not set, so the address of the page cannot be found.',
    });
  }),
);
