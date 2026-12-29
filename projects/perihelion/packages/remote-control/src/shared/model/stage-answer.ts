// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { FlashForecast } from '#src/shared/model/flash-forecast.ts';

/**
 * What the stage answers to a command that can change how the room flashes (`setShow`, `setFixtures`, `setStrobes`,
 * `setPixelLines`, `setScreens`, `setColourPresets`, `setScreenPresets`): what it expects of the limit on flicker.
 */
export const StageAnswer = Schema.Struct({
  flashForecast: FlashForecast.annotate({
    description:
      'Whether the limit on flicker leaves out a flash in the five seconds ahead, for the whole room with this command in it. While the Show runs and a picture you put on the LED panels moves, the Stage is still looking: the state then tells what it finds. The command is taken whatever this says.',
  }),
});

/**
 * What the stage answers to a command that can change how the room flashes.
 */
export type StageAnswer = typeof StageAnswer.Type;
