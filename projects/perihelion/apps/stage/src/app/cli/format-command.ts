import { Effect } from 'effect';
import { Command, Flag } from 'effect/cli';

import { StageProject } from '#src/shared/api/stage-project.ts';
import { checkSources, writeSources } from '#src/shared/lib/source-format.ts';

/**
 * `format`: lays out the project's C++ and C# with clang-format, or with `--check` fails where it would change a file.
 */
export const formatCommand = Command.make(
  'format',
  {
    shouldOnlyCheck: Flag.Boolean('check').pipe(Flag.withDefault(false), Flag.withDescription('Change nothing: fail where clang-format would change a file')),
  },
  ({ shouldOnlyCheck }) => {
    return Effect.gen(function* () {
      const stageProject = yield* StageProject;

      if (shouldOnlyCheck) {
        return yield* checkSources(stageProject.root);
      }

      yield* writeSources(stageProject.root);
    });
  },
).pipe(Command.withDescription("Lay out the C++ and C# below Source/ with clang-format in the project's .clang-format style"));
