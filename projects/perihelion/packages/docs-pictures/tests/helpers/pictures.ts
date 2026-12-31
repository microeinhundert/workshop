import type { Recipes } from '#src/features/recipes/model/recipe.ts';
import { stageRecipe } from '#src/features/recipes/model/stage-recipe.ts';

/**
 * A picture of the stage, one cut from it, one of the Opening, one of a loaded
 * Score, one of the built-in Show by itself and the flash warning.
 */
export const PICTURES: Recipes = {
  card: {
    from: 'red-rails',
    height: 63,
    kind: 'cut',
    width: 120,
  },
  opening: {
    artist: 'Nova Kestrel',
    kind: 'opening',
    resolution: '1920x1080',
    seconds: 22,
    view: 'floor',
    width: 80,
  },
  'red-rails': stageRecipe({
    requests: [
      {
        example: 'red-rails.json',
      },
    ],
    seconds: 16.25,
    view: 'crane',
    width: 160,
  }),
  score: {
    kind: 'show',
    resolution: '1920x1080',
    score: 'tempo-change',
    seconds: 24,
    view: 'floor',
    width: 80,
  },
  show: {
    kind: 'show',
    resolution: '1920x1080',
    seconds: 7.9,
    view: 'floor',
    width: 80,
  },
  warning: {
    kind: 'warning',
    moment: 'start',
    resolution: '1366x768',
    seconds: 0,
    view: 'floor',
    width: 80,
  },
};
