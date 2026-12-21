import { Effect } from 'effect';
import { Command, Flag } from 'effect/cli';

import { lintSources } from '#src/shared/lib/source-lint.ts';

/**
 * The flags of `lint`.
 */
interface LintFlags {
  readonly shouldFix: boolean;
}

/**
 * Analyses the project's C++ with clang-tidy, or first applies the fixes of the checks whose fixes are safe.
 */
const lint = Effect.fn('lint')(function* ({ shouldFix }: LintFlags) {
  yield* lintSources(shouldFix);
});

/**
 * `lint`: analyses the C++ below `Source/` with clang-tidy over the build tool's compile database, printing each
 * finding as `file:line:column check message`, and fails where it finds anything.
 */
export const lintCommand = Command.make(
  'lint',
  {
    shouldFix: Flag.Boolean('fix').pipe(Flag.withDefault(false), Flag.withDescription('First apply the fixes of the checks whose fixes are safe (then run fmt:source), and report what is left')),
  },
  lint,
).pipe(Command.withDescription("Analyse the C++ below Source/ with clang-tidy in the checks of the project's .clang-tidy, over the build tool's compile database"));
