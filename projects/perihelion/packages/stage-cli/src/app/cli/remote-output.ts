// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { LookupTable } from '@microeinhundert/effect-kit';
import { type FlashForecast, type StageAnswer, StageState } from '@microeinhundert/perihelion-remote-control';
import { Console, Effect, Schema } from 'effect';

/**
 * Writes the stage's state as one line of JSON.
 */
const encodeState = Schema.encodeEffect(Schema.fromJsonString(StageState));

/**
 * Prints the stage's state as one line of JSON in the client's words.
 */
export const printState = Effect.fn('printState')(function* (state: StageState) {
  const line = yield* encodeState(state).pipe(Effect.orDie);

  yield* Console.log(line);
});

/**
 * What a person reads of each forecast of the room's flashes: nothing where every flash passes.
 */
const FORECAST_LINES = LookupTable.make<FlashForecast, readonly string[]>({
  looking: ['the stage is still looking whether its limit on flicker leaves out a flash of the room: watch prints what it finds, and get-state does in a moment'],
  'none-held-back': [],
  'some-held-back': ['in the next five seconds the stage leaves out some of the room’s flashes, to keep to its limit on flicker (get-state counts them)'],
});

/**
 * Prints that lights were programmed, by their name, and what the
 * stage expects of its limit on flicker where a flash may be left out.
 */
export const printProgrammed = Effect.fn('printProgrammed')(function* (what: string, { flashForecast }: StageAnswer) {
  yield* Console.log(`programmed the ${what}`);
  yield* Effect.forEach(
    FORECAST_LINES.entries[flashForecast],
    (line) => {
      return Console.log(line);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});
