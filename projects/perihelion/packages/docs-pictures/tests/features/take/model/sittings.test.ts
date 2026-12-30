import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { stageRecipe } from '#src/features/recipes/model/stage-recipe.ts';
import { sittingsOf } from '#src/features/take/model/sittings.ts';

/**
 * A picture of the flames, by its name.
 */
const flames = (name: string) => {
  return {
    bodies: [],
    name,
    recipe: stageRecipe({
      seconds: 7.9,
      view: 'floor',
    }),
  };
};

describe('The sittings of some pictures', () => {
  it('are one for each size and each camera placed by hand', () => {
    const closeUp = {
      bodies: [],
      name: 'head-open',
      recipe: stageRecipe({
        camera: {
          camera: '9.6,9,2.5',
          focalLength: 35,
          target: '9.6,1.8,-3.6',
        },
        playedFrom: 4,
        seconds: 16,
        view: 'floor',
      }),
    };

    assert.deepStrictEqual(sittingsOf([flames('flames'), closeUp]), [
      {
        flags: ['--resolution=1920x1080'],
        plan: {
          pictures: [
            {
              name: 'docs_flames',
              requests: [],
              seconds: 7.9,
              view: 'floor',
              zoom: 1,
            },
          ],
        },
      },
      {
        flags: ['--resolution=1920x1080', '--camera=9.6,9,2.5', '--target=9.6,1.8,-3.6', '--focal-length=35'],
        plan: {
          pictures: [
            {
              name: 'docs_head-open',
              playedFrom: 4,
              requests: [],
              seconds: 16,
              view: 'floor',
              zoom: 1,
            },
          ],
        },
      },
    ]);
  });

  it('take fifty pictures at most, as many as one run of the stage takes', () => {
    const pictures = Array.makeBy(51, (index) => {
      return flames(`flames-${index}`);
    });

    assert.strictEqual(sittingsOf(pictures).length, 2);
  });
});
