import { Function, Option, Struct } from 'effect';

import type { Transport } from '#src/features/playback/model/stage-control.ts';
import { useCountedSeconds } from '#src/pages/launcher-page/use-counted-seconds.ts';
import { type ShowMover, useHeldMoment } from '#src/pages/launcher-page/use-held-moment.ts';

/**
 * The moment the timeline shows, and what moves it.
 */
export interface ShowPosition {
  /**
   * Moves the timeline while the person holds it.
   */
  readonly hold: (seconds: number) => void;
  /**
   * Lets go of the timeline: asks the Stage to go where it was moved, where it was.
   */
  readonly release: () => void;
  readonly seconds: number;
  /**
   * Plays the paused Show, or pauses the playing one: where the person moved the timeline to, if the Stage is not there
   * yet, and otherwise where it stands.
   */
  readonly turn: () => void;
}

/**
 * Follows the moment the Show is at, and lets the person move it. The Stage is asked once, as they let go.
 */
export const useShowPosition = (transport: Transport, mover: ShowMover): ShowPosition => {
  const counted = useCountedSeconds(transport);
  const { held, hold, send } = useHeldMoment(transport, mover);
  const { isPlaying } = transport;

  const seconds = Option.match(held, {
    onNone: Function.constant(counted),
    onSome: Struct.get('seconds'),
  });

  return {
    hold,
    release: () => {
      if (Option.isSome(held) && !held.value.isReleased) {
        send({
          isPlaying,
          seconds,
        });
      }
    },
    seconds,
    turn: () => {
      send({
        isPlaying: !isPlaying,
        seconds,
      });
    },
  };
};
