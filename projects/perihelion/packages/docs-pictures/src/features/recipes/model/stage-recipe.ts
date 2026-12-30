import type { StageRecipe } from '#src/features/recipes/model/recipe.ts';

/**
 * What a recipe says of a picture of the stage: its second and its View, and the rest where it differs from most.
 */
type StageMoment = Partial<StageRecipe> & Pick<StageRecipe, 'seconds' | 'view'>;

/**
 * The size most pictures are captured at.
 */
export const RESOLUTION = '1920x1080';

/**
 * The width of a picture across the text of a page, pixels.
 */
export const PAGE_WIDTH = 1280;

/**
 * The recipe of a picture of the stage, as wide as a page's text and sent nothing where it does not say.
 */
export const stageRecipe = (moment: StageMoment): StageRecipe => {
  return {
    kind: 'stage',
    requests: [],
    resolution: RESOLUTION,
    width: PAGE_WIDTH,
    zoom: 1,
    ...moment,
  };
};
