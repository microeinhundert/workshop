import { Effect } from 'effect';
import { Argument, Command, Flag } from 'effect/cli';

import { pathArgument } from '#src/app/cli/schema-flag.ts';
import { checkSources, writeSources } from '#src/features/source-format/lib/source-format.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';

/**
 * What `format` is given.
 */
interface FormatInput {
  readonly names: readonly string[];
  readonly shouldOnlyCheck: boolean;
}

/**
 * Lays out the C++, HLSL and C# of the files named, or of the
 * project's whole source, or only checks that it is laid out.
 */
const format = Effect.fn('format')(function* ({ names, shouldOnlyCheck }: FormatInput) {
  const { root } = yield* StageProject;

  if (shouldOnlyCheck) {
    return yield* checkSources(root, names);
  }

  yield* writeSources(root, names);
});

/**
 * `format`: lays out the project's C++, HLSL and C# with
 * clang-format, or with `--check` fails where it would change a file.
 */
export const formatCommand = Command.make(
  'format',
  {
    names: pathArgument('file').pipe(
      Argument.withDescription("A file or folder to lay out, from the stage's folder or the repository's, and no other; one that is not there or no source of Source/ or Shaders/ is passed over. Without one, both folders are laid out"),
      Argument.variadic(),
    ),
    shouldOnlyCheck: Flag.Boolean('check').pipe(Flag.withDefault(false), Flag.withDescription('Change nothing: fail where clang-format would change a file')),
  },
  format,
).pipe(Command.withDescription("Lay out the shaders of Shaders/ and the C++ and C# below Source/, with the HLSL in it, with clang-format in the project's .clang-format style"));
