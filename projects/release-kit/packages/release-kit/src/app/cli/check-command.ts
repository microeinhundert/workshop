import { Console, Effect, Path } from 'effect';
import { Command, Flag } from 'effect/cli';

import { repositoryCheck } from '#src/features/check/lib/repository-check.ts';
import { Runner } from '#src/shared/api/runner.ts';

/**
 * Runs the repository-wide check and says what it checked, on standard output and in the job summary.
 */
const check = Effect.fn('check')(function* (flags: { readonly base: string; readonly root: string }) {
  const path = yield* Path.Path;
  const runner = yield* Runner;
  const checked = yield* repositoryCheck(path.resolve(flags.root), flags.base);
  const counts = `${checked.projects} Projects, ${checked.targets} targets`;

  yield* Console.log(`release-kit check passed: ${counts}.`);
  yield* runner.summary(`## release-kit check\n\nPassed: ${counts}.\n`);
});

/**
 * `check`: the repository-wide pull request check over every Project's configuration in the repository, against the
 * pull request's base. It takes no `--config`, since it checks them all.
 */
export const checkCommand = Command.make(
  'check',
  {
    base: Flag.String('base').pipe(Flag.withDescription("The pull request's base, a commit or ref the checkout holds; changes are counted from where its history meets HEAD")),
    root: Flag.String('root').pipe(Flag.withDefault('.'), Flag.withDescription('A folder of the repository to check; the working directory when absent')),
  },
  check,
).pipe(Command.withDescription("Check every Project's changesets and feeding workspaces in a pull request, over the whole repository"));
