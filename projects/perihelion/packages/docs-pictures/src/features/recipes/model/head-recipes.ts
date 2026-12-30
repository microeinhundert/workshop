import { Record, type Schema, Struct } from 'effect';

import type { RecipeCamera } from '#src/features/recipes/model/recipe.ts';
import { stageRecipe } from '#src/features/recipes/model/stage-recipe.ts';

/**
 * The example that lights one head of the rear truss alone, with a gobo in it.
 */
const LEAVES = 'lights/leaves-on-the-deck.json';

/**
 * The camera over the pool of light that head throws on the deck, which no View shows close up.
 */
const OVER_THE_POOL: RecipeCamera = {
  camera: '9.6,9.8,1.7',
  focalLength: 47,
  target: '9.6,1.8,-3.2',
};

/**
 * A second of the Show with little light on the deck besides the head's.
 */
const DARK_SECOND = 16.25;

/**
 * The width of a picture of one look, of which several stand beside each other, pixels.
 */
const LOOK_WIDTH = 640;

/**
 * White as a request writes it: every channel of the colour full.
 */
const WHITE = Record.fromIterableWith(['R', 'G', 'B'], (channel) => {
  return [channel, 1];
});

/**
 * One value of a channel, as a request writes it.
 */
const values = (value: number) => {
  return {
    Values: [value],
  };
};

/**
 * What makes that head's beam open and white, whatever colour the Show gives it, and dim
 * enough that the deck keeps its texture: the head sets a colour's hue alone.
 */
const OPEN_BEAM = {
  Color: {
    Values: [WHITE],
  },
  Dimmer: values(0.5),
  RotatingGobo: null,
  RotatingGoboAngle: null,
};

/**
 * The picture of that head with an open beam and the given channels in it.
 */
const headLook = (channels: Schema.JsonObject) => {
  return stageRecipe({
    camera: OVER_THE_POOL,
    requests: [
      {
        example: LEAVES,
        parameters: Struct.assign(OPEN_BEAM, channels),
      },
    ],
    seconds: DARK_SECOND,
    view: 'floor',
    width: LOOK_WIDTH,
  });
};

/**
 * The pictures of what the channels of one moving head do to its beam.
 */
export const HEAD_RECIPES = {
  'head-animation': headLook({
    AnimationWheel: values(1),
  }),
  'head-blades': headLook({
    Framing: [
      {
        Angle: values(20),
        Insertion: values(0.45),
      },
    ],
  }),
  'head-colour-split': headLook({
    ColorWheel: values(1.5),
  }),
  'head-iris': headLook({
    Iris: values(0.3),
  }),
  'head-open': headLook({}),
  'head-prism-circular': headLook({
    Prism: {
      Prism: 'Circular',
    },
    RotatingGobo: values(2),
  }),
  'head-rotating-leaves': headLook({
    RotatingGobo: values(3),
  }),
  'head-static-dots': headLook({
    StaticGobo: values(3),
  }),
  'leaves-on-the-deck': stageRecipe({
    camera: OVER_THE_POOL,
    requests: [
      {
        example: LEAVES,
      },
    ],
    seconds: DARK_SECOND,
    view: 'floor',
  }),
};
