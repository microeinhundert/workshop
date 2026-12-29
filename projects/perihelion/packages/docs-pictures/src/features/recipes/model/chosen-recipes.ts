import { Array, Function, Option, pipe, Record, Result } from 'effect';

import { capturedAs, type Recipes } from '#src/features/recipes/model/recipe.ts';
import { PictureUnknown } from '#src/shared/model/picture-failures.ts';

/**
 * The name of the picture whose capture the picture of a name is made from.
 */
const captureOf = (recipes: Recipes) => {
  return (name: string) => {
    return pipe(
      Record.get(recipes, name),
      Option.match({
        onNone: Function.constant(name),
        onSome: (recipe) => {
          return capturedAs(name, recipe);
        },
      }),
    );
  };
};

/**
 * The recipes of the pictures named, all of them where none is, each with every picture made from the same capture:
 * a cut with its source, and a source with its cuts. Fails with `PictureUnknown` where a name has no recipe.
 */
export const requireChosenRecipes = (recipes: Recipes, names: readonly string[]): Result.Result<Recipes, PictureUnknown> => {
  const unknown = Array.filter(names, (name) => {
    return !Record.has(recipes, name);
  });

  if (Array.isReadonlyArrayNonEmpty(unknown)) {
    return Result.fail(
      PictureUnknown.make({
        message: `No picture of the docs is named ${Array.join(unknown, ', ')}. There are: ${Array.join(Record.keys(recipes), ', ')}.`,
      }),
    );
  }

  if (Array.isReadonlyArrayEmpty(names)) {
    return Result.succeed(recipes);
  }

  const captures = Array.map(names, captureOf(recipes));

  return Result.succeed(
    Record.filter(recipes, (recipe, name) => {
      return Array.contains(captures, capturedAs(name, recipe));
    }),
  );
};
