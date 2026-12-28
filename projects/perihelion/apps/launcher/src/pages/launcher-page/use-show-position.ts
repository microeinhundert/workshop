import { Function, Option, Struct } from 'effect';

import type { Transport } from '#src/features/playback/model/stage-control.ts';
import { useCountedSeconds } from '#src/pages/launcher-page/use-counted-seconds.ts';
import { type ShowMover, useHeldMoment } from '#src/pages/launcher-page/use-held-moment.ts';

/**
 * The moment the timeline shows, and what moves it.
 */
export interface ShowPosition {
  /**
   * Lets the timeline follow the Show again, wherever it was moved.
   */
  readonly follow: () => void;
  /**
   * Moves the timeline while the person holds it.
   */
  readonly hold: (seconds: number) => void;
  /**
   * Lets go of the timeline: asks the Stage to go where it was moved.
   */
  readonly release: (seconds: number) => void;
  readonly seconds: number;
  /**
   * Plays the paused Show, or pauses the playing one, at the moment the timeline shows.
   */
  readonly turn: () => void;
}

/**
 * Follows the moment the Show is at, and lets the person move it. The Stage is asked once, as they let go.
 */
export const useShowPosition = (transport: Transport, mover: ShowMover): ShowPosition => {
  const counted = useCountedSeconds(transport);
  const { follow, held, hold, send } = useHeldMoment(transport, mover);

  const seconds = Option.match(held, {
    onNone: Function.constant(counted),
    onSome: Struct.get('seconds'),
  });

  return {
    follow,
    hold,
    release: (moment) => {
      send(moment, ({ isPlaying }) => {
        return isPlaying;
      });
    },
    seconds,
    turn: () => {
      send(seconds, Function.constant(!transport.isPlaying));
    },
  };
};
