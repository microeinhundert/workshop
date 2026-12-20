import { Command } from 'effect/cli';

import { compareFrames } from '#src/features/comparison/lib/frame-comparison.ts';

/**
 * `compare frames`: the reference frames beside the Unreal captures of the same shots.
 */
const compareFramesCommand = Command.make('frames', {}, () => {
  return compareFrames;
}).pipe(Command.withDescription('Set each reference frame (Saved/Reference/frames/<shot>.png) beside the Unreal capture of the same shot (Saved/Agent/<shot>.png) into Saved/Comparison/frames/<shot>.png, listed in Saved/Comparison/manifest.json'));

/**
 * `compare`: the stage set beside the Original.
 */
export const compareCommand = Command.make('compare').pipe(Command.withDescription('Compare the stage with the Original (reference/Perihelion.html)'), Command.withSubcommands([compareFramesCommand]));
