import { Cause, Effect, Function, MutableRef, Option, type Predicate, Struct } from 'effect';
import { useState } from 'react';

import type { Transport, TransportMove } from '#src/features/playback/model/stage-control.ts';
import { type ShowMove, useMoveQueue } from '#src/pages/launcher-page/use-move-queue.ts';
import { useLatest } from '#src/shared/lib/use-latest.ts';

/**
 * A moment the timeline is kept at, wherever the Show is.
 */
interface HeldMoment {
  /**
   * What the Stage had last said when it answered the command to go there, none until it has.
   */
  readonly answeredAt: Option.Option<Transport>;
  /**
   * Whether the person picked the moment. One the page counted to is not theirs, and the Stage is never told it.
   */
  readonly isPicked: boolean;
  readonly seconds: number;
}

/**
 * A moment to keep the timeline at, and whether the person picked it.
 */
type KeptMoment = Pick<HeldMoment, 'isPicked' | 'seconds'>;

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
   * Asks the Stage to pause, to play or to go to a moment, and settles
   * once it has answered or another command took the place of this one.
   */
  readonly move: (move: TransportMove) => Promise<void>;
}

/**
 * The moment the timeline is kept at, none where it follows the Show, and what keeps it there.
 */
interface HeldTimeline {
  /**
   * Lets the timeline follow the Show again.
   */
  readonly follow: () => void;
  readonly held: Option.Option<HeldMoment>;
  /**
   * Keeps the timeline at a moment while the person moves it.
   */
  readonly hold: (seconds: number) => void;
  /**
   * Keeps the timeline at a moment the person picked until the Stage has answered, and asks it to take the Show there
   * and to play it or not, by how the Show is as the command goes. Nothing happens where the Show is gone.
   */
  readonly move: (seconds: number, isPlaying: Predicate.Predicate<Transport>) => void;
  /**
   * Keeps the timeline at a moment until the Stage has answered, and asks it to
   * play the Show or not: where the Show stands, or at the moment the timeline is
   * kept at, where the person picked that. Nothing happens where the Show is gone.
   */
  readonly turn: (seconds: number, isPlaying: Predicate.Predicate<Transport>) => void;
}

/**
 * A moment the Stage has not answered for.
 */
const unanswered = ({ isPicked, seconds }: KeptMoment): HeldMoment => {
  return {
    answeredAt: Option.none(),
    isPicked,
    seconds,
  };
};

/**
 * A moment the person picked.
 */
const picked = (seconds: number): KeptMoment => {
  return {
    isPicked: true,
    seconds,
  };
};

/**
 * Notes that the Stage has answered for a moment, and what it had last
 * said by then, unless the timeline is kept at another one since.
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
 * Whether there is a Show, and where the Stage last said it is.
 */
interface Show extends Pick<ShowMover, 'isThere'> {
  readonly transport: Transport;
}

/**
 * The moment a command keeps the timeline at, what it asks for, what the
 * Stage last said, and what changes the moment the timeline is kept at.
 */
interface Settling {
  readonly ask: (go: ShowMove) => Effect.Effect<void>;
  readonly change: (next: (held: Option.Option<HeldMoment>) => Option.Option<HeldMoment>) => void;
  readonly go: ShowMove;
  readonly latest: MutableRef.MutableRef<Show>;
  readonly moment: KeptMoment;
}

/**
 * Keeps the timeline at a moment and asks the Stage to go there, beside the page. It notes
 * that the Stage has answered or that the command broke off. Nothing happens where the Show is
 * gone: a timeline that goes lets go of what waits on it, and it may go since the Show has.
 */
const settle = ({ ask, change, go, latest, moment }: Settling) => {
  if (!MutableRef.get(latest).isThere) {
    return;
  }

  const sent = unanswered(moment);

  change(Function.constant(Option.some(sent)));
  Effect.runFork(
    ask(go).pipe(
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
            change(answeredFor(sent, MutableRef.get(latest).transport));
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
 * What takes the Show to a moment the person picked, and plays it there or not by how it is as it goes.
 */
const movedTo = (seconds: number, isPlaying: Predicate.Predicate<Transport>): ShowMove => {
  return (from) => {
    return {
      isPicked: true,
      isPlaying: isPlaying(from),
      seconds,
    };
  };
};

/**
 * What plays the Show or not, by how it is as it is asked, and leaves it where it stands or was told to go before. The
 * page counts on by itself, so a moment of its own would move the Show a little, and any moment ends the Opening.
 */
const turned = (isPlaying: Predicate.Predicate<Transport>): ShowMove => {
  return (from) => {
    return {
      isPicked: from.isPicked,
      isPlaying: isPlaying(from),
      seconds: from.seconds,
    };
  };
};

/**
 * What moves a Show and what plays or pauses it, by what the Show has for it and the moment its timeline shows as
 * kept. A moment the person picked goes with the command, also where the Stage was asked for it before and has not
 * said that the Show is there: it may have refused, or not answered.
 */
const asking = (settling: Omit<Settling, 'go' | 'moment'>, shown: Option.Option<HeldMoment>): Pick<HeldTimeline, 'move' | 'turn'> => {
  /**
   * Keeps the timeline at a moment and asks the Stage, for the moment too where the person picked it.
   */
  const send = (moment: KeptMoment, isPlaying: Predicate.Predicate<Transport>) => {
    settle({
      ...settling,
      go: moment.isPicked ? movedTo(moment.seconds, isPlaying) : turned(isPlaying),
      moment,
    });
  };

  return {
    move: (seconds, isPlaying) => {
      send(picked(seconds), isPlaying);
    },
    turn: (seconds, isPlaying) => {
      send(
        {
          isPicked: Option.exists(shown, Struct.get('isPicked')),
          seconds,
        },
        isPlaying,
      );
    },
  };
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
export const useHeldMoment = (transport: Transport, mover: ShowMover): HeldTimeline => {
  const show = {
    ...mover,
    transport,
  };

  const latest = useLatest<Show>(show);
  const queue = useMoveQueue(show);
  const [held, setHeld] = useState(Option.none<HeldMoment>);
  const shown = Option.filter(held, isShown(transport));

  useLetGo(mover.isRefused, setHeld);
  useLetGo(!mover.isThere, setHeld);

  return {
    follow: () => {
      setHeld(Option.none());
    },
    held: shown,
    hold: (seconds) => {
      setHeld(Option.some(unanswered(picked(seconds))));
    },
    ...asking(
      {
        ask: queue,
        change: setHeld,
        latest,
      },
      shown,
    ),
  };
};
