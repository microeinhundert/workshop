import { Command, Flag } from 'effect/cli';

import { lintSources } from '#src/shared/lib/source-lint.ts';

/**
 * `lint`: analyses the C++ below `Source/` with clang-tidy over the build tool's compile database, or only what a
 * change since a commit reaches of it, printing each finding as `file:line:column check message`, and fails where it
 * finds anything.
 */
export const lintCommand = Command.make(
  'lint',
  {
    shouldFix: Flag.Boolean('fix').pipe(Flag.withDefault(false), Flag.withDescription('First apply the fixes of the checks whose fixes are safe (then run fmt:source), and report what is left')),
    since: Flag.String('since').pipe(
      Flag.optional,
      Flag.withDescription('Check only the translation units that changed since this commit, committed or not, and those that include a file that did, which the dependency files of the last unreal:build tell: what to run before a commit'),
    ),
  },
  lintSources,
).pipe(Command.withDescription("Analyse the C++ below Source/ with clang-tidy in the checks of the project's .clang-tidy, over the build tool's compile database"));
