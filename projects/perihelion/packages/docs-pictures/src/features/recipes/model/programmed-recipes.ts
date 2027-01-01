import { stageRecipe } from '#src/features/recipes/model/stage-recipe.ts';

/**
 * The request that stores the drawing the pictures of the lamp show.
 */
const STORE_THE_LAMP = {
  example: 'requests/set-screen-drawings.json',
};

/**
 * The second the lamp is shown at: the lines that draw themselves over eight beats stand at a third of the way.
 */
const LAMP_SECOND = 8.75;

/**
 * How long the Show plays into the picture of an effect that is fired, seconds.
 */
const PLAYED = 12;

/**
 * The picture from the floor of a stage that was sent one example, held at a second.
 */
const sent = (example: string, seconds: number) => {
  return stageRecipe({
    requests: [
      {
        example,
      },
    ],
    seconds,
    view: 'floor',
  });
};

/**
 * The picture from the floor of an effect that is fired, which the Show plays into.
 */
const fired = (example: string, seconds: number) => {
  return stageRecipe({
    playedFrom: seconds - PLAYED,
    requests: [
      {
        example,
      },
    ],
    seconds,
    view: 'floor',
  });
};

/**
 * The picture of the lamp on the LED wall, as one example shows it.
 */
const lamp = (example: string) => {
  return stageRecipe({
    requests: [
      STORE_THE_LAMP,
      {
        example,
      },
    ],
    seconds: LAMP_SECOND,
    view: 'floor',
  });
};

/**
 * The picture of the Rails from the crane, closer than its View stands.
 */
const rails = (example: string) => {
  return stageRecipe({
    requests: [
      {
        example,
      },
    ],
    seconds: 16.25,
    view: 'crane',
    zoom: 1.5,
  });
};

/**
 * The pictures of a stage that was sent a request, most of them the one the picture stands beside.
 */
export const PROGRAMMED_RECIPES = {
  'amber-cue': sent('lights/call-a-cue.json', 16.25),
  aurora: sent('requests/set-screens.json', 2.8),
  'co2-jets': fired('lights/fire-the-jets.json', 66.2),
  confetti: stageRecipe({
    playedFrom: 10,
    requests: [
      {
        example: 'lights/fire-the-confetti.json',
      },
    ],
    seconds: 42,
    view: 'crane',
  }),
  'lamp-cut-out': lamp('visuals/cut-out-the-lamp.json'),
  'lamp-drawing': lamp('visuals/draw-the-lines.json'),
  'lamp-fill': lamp('visuals/fill-the-lamp.json'),
  'lamp-glowing': lamp('visuals/show-a-drawing.json'),
  'lamp-pool-lit': lamp('visuals/light-the-pool.json'),
  'laser-fan': sent('lights/laser-fan.json', 2.8),
  'laser-sheet': stageRecipe({
    requests: [
      {
        example: 'lights/laser-fan.json',
        parameters: {
          Beams: {
            Values: [0],
          },
        },
      },
    ],
    seconds: 2.8,
    view: 'floor',
  }),
  'laser-tunnels': sent('lights/draw-a-tunnel.json', 17),
  'laser-waves': sent('lights/draw-a-laser-wave.json', 17),
  'pixel-lines-runners': stageRecipe({
    requests: [{ example: 'lights/run-along-the-roof.json' }],
    seconds: 16.25,
    view: 'hall',
  }),
  'rails-gradient': rails('lights/lay-a-gradient.json'),
  'red-rails': rails('lights/red-rails.json'),
  'rings-over-curtains': sent('visuals/ring-the-curtains.json', 16.25),
  smoke: fired('lights/blow-the-smoke.json', 28),
  // They fire at second 12, and the Show stands about half a second short of the one asked.
  sparks: fired('lights/fire-the-sparks.json', 13.1),
  'torn-rings': sent('visuals/tear-the-rings.json', 2.8),
  'twisted-stars': sent('visuals/twist-the-stars.json', 2.8),
  wash: sent('lights/make-a-wash.json', 2.8),
};
