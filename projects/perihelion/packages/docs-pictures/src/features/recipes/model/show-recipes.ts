import type { ShowRecipe } from '#src/features/recipes/model/recipe.ts';
import { PAGE_WIDTH, RESOLUTION } from '#src/features/recipes/model/stage-recipe.ts';

/**
 * The width of a picture of a View, of which two stand beside each other, pixels.
 */
const VIEW_WIDTH = 800;

/**
 * The recipe of a picture of the Show, as wide as a page's text where it does not say.
 */
const showRecipe = (moment: Partial<ShowRecipe> & Pick<ShowRecipe, 'seconds' | 'view'>): ShowRecipe => {
  return {
    kind: 'show',
    resolution: RESOLUTION,
    width: PAGE_WIDTH,
    ...moment,
  };
};

/**
 * The pictures of the Show as it plays by itself.
 */
export const SHOW_RECIPES = {
  'crane-crown': showRecipe({
    seconds: 47.4,
    view: 'crane',
  }),
  flames: showRecipe({
    seconds: 7.9,
    view: 'floor',
  }),
  'floor-rise': showRecipe({
    seconds: 2.2,
    view: 'floor',
  }),
  'floor-tunnels': showRecipe({
    seconds: 9.4,
    view: 'floor',
  }),
  // The landing page shows it behind its headline, across the whole width.
  'floor-wings': showRecipe({
    resolution: '2560x1440',
    seconds: 42,
    view: 'floor',
    width: 2560,
  }),
  // The moment the page on Scores captures.
  'loaded-score': showRecipe({
    score: 'tempo-change',
    seconds: 24,
    view: 'floor',
  }),
  // The strobes are still white-hot, and the flames that fire with them have risen.
  'strobes-hit': showRecipe({
    seconds: 45.13,
    view: 'crane',
  }),
  'view-booth': showRecipe({
    seconds: 32.34,
    view: 'booth',
    width: VIEW_WIDTH,
  }),
  'view-crane': showRecipe({
    seconds: 50.6,
    view: 'crane',
    width: VIEW_WIDTH,
  }),
  'view-floor': showRecipe({
    seconds: 42.6,
    view: 'floor',
    width: VIEW_WIDTH,
  }),
  'view-front-row': showRecipe({
    seconds: 45.02,
    view: 'front-row',
    width: VIEW_WIDTH,
  }),
  'view-hall': showRecipe({
    seconds: 16.8,
    view: 'hall',
    width: VIEW_WIDTH,
  }),
  'view-in-crowd': showRecipe({
    seconds: 5,
    view: 'in-crowd',
    width: VIEW_WIDTH,
  }),
  'view-stage': showRecipe({
    seconds: 47.34,
    view: 'stage',
    width: VIEW_WIDTH,
  }),
};
