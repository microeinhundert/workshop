import { Argument, Command } from 'effect/cli';

import { writeExampleShows } from '#src/features/example-shows/lib/write-example-shows.ts';

/**
 * `examples`: writes the example Scores into a folder that `game` and `capture` serve.
 */
export const examplesCommand = Command.make(
  'examples',
  {
    folder: Argument.Directory('folder', {
      mustExist: false,
    }).pipe(Argument.withDescription('The folder to write into, made where there is none; files of the same names in it are replaced. A relative path starts at the folder of the stage')),
  },
  ({ folder }) => {
    return writeExampleShows(folder);
  },
).pipe(Command.withDescription('Write three example Scores into a folder, each with its music and a sound made from it, for the --serve of game and capture'));
