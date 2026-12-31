import { atLeast } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Effect, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { lintSources } from '#src/features/source-lint/lib/source-lint.ts';
import { requireFlagsTogether } from '#src/features/source-lint/model/lint-request.ts';

/**
 * `lint`: analyses the C++ below `Source/` with clang-tidy over the build tool's compile database, or only what a
 * change since a commit reaches of it, printing each finding as `file:line:column check message`, and fails where it
 * finds anything. Fails with `LintFlagsRefused` before it runs where `--fix` is given with a flag of a lint at a stop.
 */
export const lintCommand = Command.make(
  'lint',
  {
    atMost: schemaFlag(Primitive.Int, 'at-most', Schema.Int.check(atLeast(1))).pipe(
      Flag.optional,
      Flag.withMetavar('units'),
      Flag.withDescription('Check no translation unit where there are more than this many to check, and fail with the command that checks them: for a run at a stop, whose time is short'),
    ),
    shouldFix: Flag.Boolean('fix').pipe(Flag.withDefault(false), Flag.withDescription('First apply the fixes of the checks whose fixes are safe (then run fmt:source), and report what is left')),
    shouldPassUnbuilt: Flag.Boolean('if-built').pipe(
      Flag.withDefault(false),
      Flag.withDescription('Pass with one line where this checkout holds no built stage, without looking for the engine, its toolchain or LLVM: for a run at a stop, in the cloud and in CI'),
    ),
    since: Flag.String('since').pipe(
      Flag.optional,
      Flag.withDescription(
        'Check only the translation units that changed since this commit, committed or not, and those that include a file that did, which the dependency files of the last unreal:build tell: what to run before a commit. A changed Build.cs reaches the units of its module, or every unit where another module is built on it, as Perihelion.Build.cs does, since it sets their compiler arguments; a changed .clang-tidy, Target.cs, .uproject or .uplugin always reaches every unit',
      ),
    ),
  },
  lintSources,
).pipe(
  Command.validate((request) => {
    return Effect.fromResult(requireFlagsTogether(request));
  }),
  Command.withDescription("Analyse the C++ below Source/ with clang-tidy in the checks of the project's .clang-tidy, over the build tool's compile database"),
);
