import { atLeast } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Schema } from 'effect';
import { Argument, Command, Flag, Primitive } from 'effect/cli';

import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { profileGpu } from '#src/features/profile/lib/gpu-profile.ts';

/**
 * `profile gpu`: what the frames of a CSV profile took on the GPU, in numbers.
 */
const profileGpuCommand = Command.make(
  'gpu',
  {
    file: Argument.File('csv', {
      mustExist: true,
    }).pipe(Argument.withDescription('The CSV profile a run with -csvGpuStats wrote, such as Saved/Profiling/CSV/Profile(<time>).csv')),
    frames: schemaFlag(Primitive.Int, 'frames', Schema.Int.check(atLeast(1))).pipe(
      Flag.withDefault(1),
      Flag.withDescription("Fail where fewer frames than this hold the GPU's passes, a few fewer than the run was to profile, since the last two or three never do"),
    ),
  },
  profileGpu,
).pipe(
  Command.withDescription(
    "Print what the frames of a CSV profile took, as JSON in milliseconds: the median frame time, the median GPU total (GPUTime) and the median of every GPU pass, the costliest first, and the passes that read 0 in every frame, for each variant of a run that alternated its settings (Perihelion.Alternate) with what its rounds' medians lie between, or for the whole profile",
  ),
);

/**
 * `profile`: the profiles the engine wrote.
 */
export const profileCommand = Command.make('profile').pipe(Command.withDescription('Read the profiles the engine wrote'), Command.withSubcommands([profileGpuCommand]));
