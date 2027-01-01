import { Context, Effect, Layer, Option } from 'effect';

import { requireHeardClicks, SOUND_RATE } from '#src/features/sync/model/heard-clicks.ts';
import { type MadeRecording, madeSound } from '#tests/helpers/made-recordings.ts';

/**
 * A recording of the screen and the computer's own sound, whose light comes 25 ms after its sound.
 */
export const SCREEN: MadeRecording = {
  exposure: 0,
  frameRate: 60,
  isInRoom: false,
  isUneven: false,
  offset: 0.025,
  offsetGain: 0,
  stageRate: Option.none(),
};

/**
 * A telephone's film in a lit room, whose light comes 30 ms before its sound.
 */
export const FILM: MadeRecording = {
  exposure: 0.004,
  frameRate: 60,
  isInRoom: true,
  isUneven: true,
  offset: -0.03,
  offsetGain: 0,
  stageRate: Option.none(),
};

/**
 * The clicks heard in the two recordings, searched once for all tests of a file: it takes
 * seconds for each, and a light that comes at another moment changes nothing of them.
 */
export class HeardRecordings extends Context.Service<HeardRecordings>()('@microeinhundert/perihelion-stage-cli/tests/helpers/heard-recordings/HeardRecordings', {
  make: Effect.gen(function* () {
    const film = yield* Effect.fromResult(requireHeardClicks(madeSound(FILM, SOUND_RATE)));
    const screen = yield* Effect.fromResult(requireHeardClicks(madeSound(SCREEN, SOUND_RATE)));

    return {
      film,
      screen,
    };
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);
}
