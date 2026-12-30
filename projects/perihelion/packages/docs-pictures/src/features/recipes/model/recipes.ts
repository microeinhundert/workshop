import { HEAD_RECIPES } from '#src/features/recipes/model/head-recipes.ts';
import { PROGRAMMED_RECIPES } from '#src/features/recipes/model/programmed-recipes.ts';
import type { Recipes } from '#src/features/recipes/model/recipe.ts';
import { SHOW_RECIPES } from '#src/features/recipes/model/show-recipes.ts';

/**
 * The recipe of every picture in the docs' folder of captures, by the name of its file.
 */
export const RECIPES: Recipes = {
  ...HEAD_RECIPES,
  ...PROGRAMMED_RECIPES,
  ...SHOW_RECIPES,
  'flash-warning': {
    kind: 'warning',
    moment: 'start',
    // The largest window the panel fills the same share of on every display, whatever its pixel density.
    resolution: '1024x576',
    seconds: 0,
    view: 'floor',
    width: 1024,
  },
  'opening-name': {
    artist: 'Nova Kestrel',
    kind: 'opening',
    resolution: '1920x1080',
    seconds: 22,
    view: 'floor',
    width: 1280,
  },
  'social-card': {
    from: 'floor-wings',
    height: 630,
    kind: 'cut',
    width: 1200,
  },
};
