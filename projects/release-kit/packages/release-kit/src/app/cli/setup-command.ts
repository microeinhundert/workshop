// @public-surface: part of release-kit's public surface, so a change here updates its docs in the same change.

import { Console, Effect } from 'effect';
import { Command } from 'effect/cli';

import { configFlag } from '#src/app/cli/config-flag.ts';
import { repositorySetup } from '#src/features/settings/lib/repository-setup.ts';

/**
 * Makes the repository's settings what the Project needs and prints what it did, one line each.
 */
const setup = Effect.fn('setup')(function* (flags: { readonly config: string }) {
  const lines = yield* repositorySetup(flags.config);

  yield* Effect.forEach(
    lines,
    (line) => {
      return Console.log(line);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * `setup`: run once by a repository admin, with `GITHUB_TOKEN` set to an admin's token
 * (`gh auth token`) and `GITHUB_REPOSITORY` naming the repository, it makes the GitHub
 * settings the workflow token cannot (the lanes' environments, immutable releases, stale
 * lane instances deleted) and names the missing secrets; a second run changes nothing.
 */
export const setupCommand = Command.make(
  'setup',
  {
    config: configFlag,
  },
  setup,
).pipe(Command.withDescription("Make the repository's GitHub settings what the Project needs (an admin's token), and name missing secrets"));
