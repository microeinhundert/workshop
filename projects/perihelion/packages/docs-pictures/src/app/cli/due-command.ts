import { Array, Console, Effect, Record } from 'effect';
import { Command } from 'effect/cli';

import { RECIPES } from '#src/features/recipes/model/recipes.ts';
import { projectFolders } from '#src/features/take/api/project-folders.ts';
import { duePictures } from '#src/features/take/lib/due-pictures.ts';

/**
 * `docs-pictures due`: lists the pictures that were not taken by their recipe of today on the stage of today.
 */
export const dueCommand = Command.make(
  'due',
  {},
  Effect.fn('dueCommand')(function* () {
    const folders = yield* projectFolders;
    const due = yield* duePictures(folders, RECIPES);

    const lines = Array.map(due, ({ name, reason }) => {
      return `${name}: ${reason}`;
    });

    yield* Console.log(Array.join([...lines, `${due.length} of ${Record.size(RECIPES)} pictures are due.`], '\n'));
  }),
).pipe(Command.withDescription('List the pictures of the docs that are due, each with the reason; starts no stage'));
