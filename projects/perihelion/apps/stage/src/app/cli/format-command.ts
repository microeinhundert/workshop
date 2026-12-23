import { Effect } from 'effect';
import { Command, Flag } from 'effect/cli';

import { StageProject } from '#src/shared/api/stage-project.ts';
import { checkSources, writeSources } from '#src/shared/lib/source-format.ts';

/**
 * The flags of `format`.
 */
interface FormatFlags {
  readonly shouldOnlyCheck: boolean;
}

/**
 * Lays out the project's C++, HLSL and C#, or only checks that they are laid out.
 */
const format = Effect.fn('format')(function* ({ shouldOnlyCheck }: FormatFlags) {
  const stageProject = yield* StageProject;

  if (shouldOnlyCheck) {
    return yield* checkSources(stageProject.root);
  }

  yield* writeSources(stageProject.root);
});

/**
 * `format`: lays out the project's C++, HLSL and C# with clang-format, or with `--check` fails where it would change a
 * file.
 */
export const formatCommand = Command.make(
  'format',
  {
    shouldOnlyCheck: Flag.Boolean('check').pipe(Flag.withDefault(false), Flag.withDescription('Change nothing: fail where clang-format would change a file')),
  },
  format,
).pipe(Command.withDescription("Lay out the shaders of Shaders/ and the C++ and C# below Source/, with the HLSL in it, with clang-format in the project's .clang-format style"));
