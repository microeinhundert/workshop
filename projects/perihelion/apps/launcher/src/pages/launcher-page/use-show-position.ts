import { Function, MutableRef, Option, Struct } from 'effect';

import type { Transport } from '#src/features/playback/model/stage-control.ts';
import { useCountedSeconds } from '#src/pages/launcher-page/use-counted-seconds.ts';
import { movedTo, type ShowMover, turned, useHeldMoment } from '#src/pages/launcher-page/use-held-moment.ts';
import { useMutableRef } from '#src/shared/lib/use-mutable-ref.ts';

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
   * Lets go of the timeline: asks the Stage to go where it was moved, unless {@link ShowPosition.turn} has already.
   */
  readonly release: (seconds: number) => void;
  readonly seconds: number;
  /**
   * Plays the paused Show, or pauses the playing one: at the moment the timeline was moved to, where it was not let go
   * of yet, and otherwise where the Show stands.
   */
  readonly turn: () => void;
}

/**
 * Follows the moment the Show is at, and lets the person move it. The Stage is asked once, as they let go.
 */
export const useShowPosition = (transport: Transport, mover: ShowMover): ShowPosition => {
  const counted = useCountedSeconds(transport);
  const { follow, held, hold, send } = useHeldMoment(transport, mover);

  // Whether the timeline was moved since the Stage was last asked: only then is there something to let go of.
  const isMoved = useMutableRef(false);

  const seconds = Option.match(held, {
    onNone: Function.constant(counted),
    onSome: Struct.get('seconds'),
  });

  return {
    follow: () => {
      MutableRef.set(isMoved, false);
      follow();
    },
    hold: (moment) => {
      MutableRef.set(isMoved, true);
      hold(moment);
    },
    release: (moment) => {
      if (MutableRef.getAndSet(isMoved, false)) {
        send(moment, movedTo(moment, Struct.get('isPlaying')));
      }
    },
    seconds,
    turn: () => {
      const isPlaying = Function.constant(!transport.isPlaying);

      send(seconds, MutableRef.getAndSet(isMoved, false) ? movedTo(seconds, isPlaying) : turned(isPlaying));
    },
  };
};
