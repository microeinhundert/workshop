// @public-surface: part of release-kit's public surface, so a change here updates its docs in the same change.

import { Array, Console, Effect, Function, Path } from 'effect';
import { Command, Flag } from 'effect/cli';

import { repositoryCheck } from '#src/features/check/lib/repository-check.ts';
import { Runner } from '#src/shared/api/runner.ts';

/**
 * What the releases need a person for, as the part of the job summary below the counts; empty where they need none.
 */
const personFilesSection = (lines: readonly string[]) => {
  return Array.match(lines, {
    onEmpty: Function.constant(''),
    onNonEmpty: (found) => {
      return `\n### Files a person attaches\n\n${Array.join(found, '\n')}\n`;
    },
  });
};

/**
 * Runs the repository-wide check and says what it checked, and what the
 * releases need a person for, on standard output and in the job summary.
 */
const check = Effect.fn('check')(function* (flags: { readonly base: string; readonly root: string }) {
  const path = yield* Path.Path;
  const runner = yield* Runner;
  const checked = yield* repositoryCheck(path.resolve(flags.root), flags.base);
  const counts = `${checked.projects} Projects, ${checked.targets} targets`;

  const personFiles = Array.map(checked.personFiles, (line) => {
    return `- ${line}`;
  });

  yield* Console.log(Array.join([`release-kit check passed: ${counts}.`, ...personFiles], '\n'));
  yield* runner.summary(`## release-kit check\n\nPassed: ${counts}.\n${personFilesSection(personFiles)}`);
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
