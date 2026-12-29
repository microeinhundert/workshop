import { Array, Console, Effect, Record } from 'effect';
import { Argument, Command } from 'effect/cli';

import { requireChosenRecipes } from '#src/features/recipes/model/chosen-recipes.ts';
import { RECIPES } from '#src/features/recipes/model/recipes.ts';
import { projectFolders } from '#src/features/take/api/project-folders.ts';
import { duePictures } from '#src/features/take/lib/due-pictures.ts';
import { takePictures } from '#src/features/take/lib/take-pictures.ts';

/**
 * `docs-pictures take [name…]`: takes the pictures named again, or every one.
 */
const takeCommand = Command.make(
  'take',
  {
    names: Argument.String('name').pipe(Argument.withDescription('A picture, by the name a page gives it; every one where none is named'), Argument.variadic()),
  },
  Effect.fn('takeCommand')(function* ({ names }) {
    const recipes = yield* Effect.fromResult(requireChosenRecipes(RECIPES, names));
    const folders = yield* projectFolders;
    const sheet = yield* takePictures(folders, recipes, Record.keys(RECIPES));

    yield* Console.log(`took ${Record.size(recipes)} pictures; look at each, before and after: ${sheet}`);
  }),
).pipe(Command.withDescription('Take the pictures of the docs again on the built stage, a minute each, write them into the docs and lay the old beside the new on one sheet'));

/**
 * `docs-pictures due`: lists the pictures that were not taken by their recipe of today on the stage of today.
 */
const dueCommand = Command.make(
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

/**
 * `docs-pictures`: takes the pictures of the stage the docs show.
 */
export const docsPicturesCommand = Command.make('docs-pictures').pipe(Command.withDescription('Take the pictures of the stage the docs show, each by its recipe'), Command.withSubcommands([takeCommand, dueCommand]));
