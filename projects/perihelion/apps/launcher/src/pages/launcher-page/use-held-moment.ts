import { Effect, MutableRef, Option } from 'effect';
import { useEffect, useState } from 'react';

import type { Transport } from '#src/features/playback/model/stage-control.ts';
import { crashOnRejection } from '#src/shared/lib/crash-on-rejection.ts';

/**
 * A moment the timeline is kept at, wherever the Show is.
 */
interface HeldMoment {
  /**
   * What the Stage had last said when it answered the command to go there, none until it has.
   */
  readonly answeredAt: Option.Option<Transport>;
  /**
   * Whether the person has let go of it, so the Stage was asked to go there.
   */
  readonly isReleased: boolean;
  readonly seconds: number;
}

/**
 * What moves the Show on the Stage.
 */
export interface ShowMover {
  /**
   * Whether the Stage refused the last command, so the Show is where it was.
   */
  readonly isRefused: boolean;
  /**
   * Asks the Stage to go to a moment, and settles once it has answered or another command took the place of this one.
   */
  readonly move: (transport: Transport) => Promise<void>;
}

/**
 * The moment the timeline is kept at, none where it follows the Show, and what keeps it there.
 */
interface HeldTimeline {
  readonly held: Option.Option<HeldMoment>;
  /**
   * Keeps the timeline at a moment while the person moves it.
   */
  readonly hold: (seconds: number) => void;
  /**
   * Asks the Stage to go to a moment, and keeps the timeline there until the Stage has.
   */
  readonly send: (next: Transport) => void;
}

/**
 * A moment the Stage has not answered for.
 */
const unanswered = (seconds: number, isReleased: boolean): HeldMoment => {
  return {
    answeredAt: Option.none(),
    isReleased,
    seconds,
  };
};

/**
 * Notes that the Stage has answered for a moment, and what it had last said by then, unless the timeline is kept at
 * another one since.
 */
const answeredFor = (sent: HeldMoment, lastSaid: Transport) => {
  return Option.map((current: HeldMoment): HeldMoment => {
    if (current !== sent) {
      return current;
    }

    return {
      ...sent,
      answeredAt: Option.some(lastSaid),
    };
  });
};

/**
 * Whether the timeline still shows the moment it is kept at: while the person holds it, until the Stage has answered,
 * and after that until it says where the Show is now. What it says before it answers may be of the moment before.
 */
const isShown = (transport: Transport) => {
  return ({ answeredAt }: HeldMoment) => {
    return Option.isNone(answeredAt) || answeredAt.value === transport;
  };
};

/**
 * What the Stage last said, for what happens between two renders.
 */
const useLastSaid = (transport: Transport) => {
  const [lastSaid] = useState(() => {
    return MutableRef.make(transport);
  });

  useEffect(() => {
    MutableRef.set(lastSaid, transport);
  }, [lastSaid, transport]);

  return lastSaid;
};

/**
 * Keeps the timeline at a moment of the person's until the Stage is there.
 */
export const useHeldMoment = (transport: Transport, { isRefused, move }: ShowMover): HeldTimeline => {
  const lastSaid = useLastSaid(transport);
  const [held, setHeld] = useState(Option.none<HeldMoment>());

  useEffect(() => {
    if (isRefused) {
      setHeld(Option.none());
    }
  }, [isRefused]);

  return {
    held: Option.filter(held, isShown(transport)),
    hold: (seconds) => {
      setHeld(Option.some(unanswered(seconds, false)));
    },
    send: (next) => {
      const sent = unanswered(next.seconds, true);

      const moved = crashOnRejection(() => {
        return move(next);
      });

      setHeld(Option.some(sent));
      Effect.runFork(
        Effect.map(moved, () => {
          setHeld(answeredFor(sent, MutableRef.get(lastSaid)));
        }),
      );
    },
  };
};
