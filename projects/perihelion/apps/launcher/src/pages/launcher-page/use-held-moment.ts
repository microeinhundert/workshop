import { Cause, Effect, MutableRef, Option } from 'effect';
import { useEffect, useState } from 'react';

import type { Transport } from '#src/features/playback/model/stage-control.ts';
import { crashOnRejection } from '#src/shared/lib/crash-on-rejection.ts';
import { useMutableRef } from '#src/shared/lib/use-mutable-ref.ts';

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
   * Whether there is a Show to move. One that begins is not where the one before it was held.
   */
  readonly isThere: boolean;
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
 * Lets the timeline follow the Show again, unless it is kept at another moment since.
 */
const letGoOf = (sent: HeldMoment) => {
  return Option.filter((current: HeldMoment) => {
    return current !== sent;
  });
};

/**
 * Logs that a command broke off on its way: a page has no error reporter, and nobody waits for the command.
 */
const logCrash = (cause: Cause.Cause<never>) => {
  return Effect.logError('show_move_crashed').pipe(Effect.annotateLogs('cause', Cause.pretty(cause)));
};

/**
 * The moment a command asks for, what the Stage last said, and what changes the moment the timeline is kept at.
 */
interface Settling {
  readonly change: (next: (held: Option.Option<HeldMoment>) => Option.Option<HeldMoment>) => void;
  readonly lastSaid: MutableRef.MutableRef<Transport>;
  readonly sent: HeldMoment;
}

/**
 * Runs a command to go to a moment beside the page, and notes that the Stage has answered it or that it broke off.
 */
const settle = (command: () => Promise<void>, { change, lastSaid, sent }: Settling) => {
  Effect.runFork(
    crashOnRejection(command).pipe(
      Effect.matchCauseEffect({
        onFailure: (cause) => {
          return Effect.andThen(
            logCrash(cause),
            Effect.sync(() => {
              change(letGoOf(sent));
            }),
          );
        },
        onSuccess: () => {
          return Effect.sync(() => {
            change(answeredFor(sent, MutableRef.get(lastSaid)));
          });
        },
      }),
    ),
  );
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
  const lastSaid = useMutableRef(transport);

  useEffect(() => {
    MutableRef.set(lastSaid, transport);
  }, [lastSaid, transport]);

  return lastSaid;
};

/**
 * Lets go of the moment the timeline is kept at as this comes to be so. While it stays so, a moment can be held anew.
 */
const useLetGo = (isDue: boolean, setHeld: (held: Option.Option<HeldMoment>) => void) => {
  const [wasDue, setWasDue] = useState(false);

  // React renders again at once, before it shows anything of this render.
  if (wasDue !== isDue) {
    setWasDue(isDue);

    if (isDue) {
      setHeld(Option.none());
    }
  }
};

/**
 * Keeps the timeline at a moment of the person's until the Stage is there.
 */
export const useHeldMoment = (transport: Transport, { isRefused, isThere, move }: ShowMover): HeldTimeline => {
  const lastSaid = useLastSaid(transport);
  const [held, setHeld] = useState(Option.none<HeldMoment>);

  useLetGo(isRefused, setHeld);
  useLetGo(!isThere, setHeld);

  return {
    held: Option.filter(held, isShown(transport)),
    hold: (seconds) => {
      setHeld(Option.some(unanswered(seconds, false)));
    },
    send: (next) => {
      const sent = unanswered(next.seconds, true);

      setHeld(Option.some(sent));
      settle(
        () => {
          return move(next);
        },
        {
          change: setHeld,
          lastSaid,
          sent,
        },
      );
    },
  };
};
