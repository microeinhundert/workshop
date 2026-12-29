import { assert, describe, it } from '@effect/vitest';
import { Effect, Record, Result, String } from 'effect';

import { requireChosenRecipes } from '#src/features/recipes/model/chosen-recipes.ts';
import { RECIPES } from '#src/features/recipes/model/recipes.ts';

describe('The recipes chosen by name', () => {
  it('are all of them where none is named', () => {
    assert.deepStrictEqual(requireChosenRecipes(RECIPES, []), Result.succeed(RECIPES));
  });

  it('are those named, a cut one with the picture it is cut from', () => {
    const chosen = Result.map(requireChosenRecipes(RECIPES, ['flames', 'social-card']), Record.keys);

    assert.deepStrictEqual(chosen, Result.succeed(['flames', 'floor-wings', 'social-card']));
  });

  it('are with a picture those cut from it', () => {
    const chosen = Result.map(requireChosenRecipes(RECIPES, ['floor-wings']), Record.keys);

    assert.deepStrictEqual(chosen, Result.succeed(['floor-wings', 'social-card']));
  });

  it.effect('are refused where a name has none', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(Effect.fromResult(requireChosenRecipes(RECIPES, ['flame'])));

      assert.isTrue(String.startsWith(failure.message, 'No picture of the docs is named flame. There are: '));
    });
  });
});
