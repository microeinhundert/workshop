import { Array, Record, Result } from 'effect';

import type { Recipes } from '#src/features/recipes/model/recipe.ts';
import { PictureUnknown } from '#src/shared/model/picture-failures.ts';

/**
 * The recipes of the pictures named, all of them where none is, each cut with the picture
 * it is cut from. Fails with `PictureUnknown` where a name has no recipe.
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

  const cutFrom = Array.flatMap(names, (name) => {
    const recipe = recipes[name];

    if (recipe?.kind !== 'cut') {
      return [];
    }

    return [recipe.from];
  });

  return Result.succeed(
    Record.filter(recipes, (_, name) => {
      return Array.contains(names, name) || Array.contains(cutFrom, name);
    }),
  );
};
