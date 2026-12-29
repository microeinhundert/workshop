import type { Recipe } from '#src/features/recipes/model/recipe.ts';

/**
 * The name of the file a picture has in the docs: a JPEG where it is cut for the social card, a WebP otherwise.
 */
export const pictureFile = (name: string, { kind }: Recipe) => {
  if (kind !== 'cut') {
    return `${name}.webp`;
  }

  return `${name}.jpg`;
};
