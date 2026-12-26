import { Effect, Function, Option, Stream, Struct } from 'effect';
import { useEffect, useState } from 'react';

import type { Transport } from '#src/features/playback/model/stage-control.ts';
import { showSeconds } from '#src/pages/launcher-page/show-time.ts';

/**
 * A moment the person moved the timeline to.
 */
interface HeldMoment {
  /**
   * Whether the person has let go of it, so the Stage was asked to go there.
   */
  readonly isReleased: boolean;
  readonly seconds: number;
  /**
   * What the Stage had last said when the person moved the timeline.
   */
  readonly transport: Transport;
}

/**
 * The moment the timeline shows, and what moves it.
 */
interface ShowPosition {
  /**
   * Moves the timeline while the person holds it.
   */
  readonly hold: (seconds: number) => void;
  /**
   * Lets go of the timeline: asks the Stage to go where it was moved, where it was.
   */
  readonly release: () => void;
  readonly seconds: number;
}

/**
 * The moment the Show is at, counted on while it plays.
 */
const useCountedSeconds = (transport: Transport) => {
  const [seconds, setSeconds] = useState(transport.seconds);

  useEffect(() => {
    const counting = new AbortController();

    const counted = Stream.runForEach(showSeconds(transport), (next) => {
      return Effect.sync(() => {
        setSeconds(next);
      });
    });

    Effect.runFork(counted, {
      signal: counting.signal,
    });

    return () => {
      counting.abort();
    };
  }, [transport]);

  return seconds;
};

/**
 * Whether the timeline still shows the moment it was moved to: while the person holds it, and after that until the
 * Stage says where the Show is now, so the timeline does not jump back in between.
 */
const isShown = (transport: Transport) => {
  return (held: HeldMoment) => {
    return !held.isReleased || held.transport === transport;
  };
};

/**
 * Follows the moment the Show is at, and lets the person move it. The Stage is asked once, as they let go.
 */
export const useShowPosition = (transport: Transport, seek: (seconds: number) => void): ShowPosition => {
  const counted = useCountedSeconds(transport);
  const [lastHeld, setHeld] = useState(Option.none<HeldMoment>());
  const held = Option.filter(lastHeld, isShown(transport));

  /**
   * Keeps the timeline at a moment, held or let go of.
   */
  const holdAs = (seconds: number, isReleased: boolean) => {
    setHeld(
      Option.some({
        isReleased,
        seconds,
        transport,
      }),
    );
  };

  return {
    hold: (seconds) => {
      holdAs(seconds, false);
    },
    release: () => {
      if (Option.isSome(held) && !held.value.isReleased) {
        holdAs(held.value.seconds, true);
        seek(held.value.seconds);
      }
    },
    seconds: Option.match(held, {
      onNone: Function.constant(counted),
      onSome: Struct.get('seconds'),
    }),
  };
};
