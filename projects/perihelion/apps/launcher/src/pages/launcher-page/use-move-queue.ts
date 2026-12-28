import { Effect, Function, MutableRef, Option, Semaphore } from 'effect';

import type { Transport } from '#src/features/playback/model/stage-control.ts';
import { crashOnRejection } from '#src/shared/lib/crash-on-rejection.ts';
import { useLatest } from '#src/shared/lib/use-latest.ts';
import { useMutableRef } from '#src/shared/lib/use-mutable-ref.ts';

/**
 * Where the Show is to go from where it is, or from where it was told to go before.
 */
export type ShowMove = (from: Transport) => Transport;

/**
 * What takes the moves of a Show to its Stage.
 */
interface MoveQueue {
  /**
   * Whether the last command was refused.
   */
  readonly isRefused: boolean;
  /**
   * Whether there is a Show to move.
   */
  readonly isThere: boolean;
  /**
   * Asks the Stage to go to a moment, and settles once it has answered.
   */
  readonly move: (transport: Transport) => Promise<void>;
  readonly transport: Transport;
}

/**
 * One move after another, where there was one before.
 */
const after = (before: Option.Option<ShowMove>, go: ShowMove): ShowMove => {
  return Option.match(before, {
    onNone: Function.constant(go),
    onSome: (earlier) => {
      return Function.flow(earlier, go);
    },
  });
};

/**
 * What the Stage did last, and what it had said of its Show by then.
 */
interface DoneMove {
  readonly isPlaying: boolean;
  readonly said: Transport;
}

/**
 * Where the Show is: where the Stage says it is, but played or not as it was told to until the Stage says anything new.
 * A move that is known to be refused changed nothing. A refusal the page has not shown yet as the next move goes is not
 * known: that one plays the Show, or not, as the refused one was to.
 */
const whereItIs = ({ isRefused, transport }: MoveQueue, done: Option.Option<DoneMove>): Transport => {
  const untold = Option.filter(done, ({ said }) => {
    return said === transport && !isRefused;
  });

  return {
    isPlaying: Option.match(untold, {
      onNone: Function.constant(transport.isPlaying),
      onSome: ({ isPlaying }) => {
        return isPlaying;
      },
    }),
    seconds: transport.seconds,
  };
};

/**
 * Asks the Stage for one move, and notes that it has answered.
 */
const askedFor = (latest: MutableRef.MutableRef<MoveQueue>, done: MutableRef.MutableRef<Option.Option<DoneMove>>, go: ShowMove) => {
  const now = MutableRef.get(latest);
  const goal = go(whereItIs(now, MutableRef.get(done)));

  return Effect.andThen(
    crashOnRejection(() => {
      return now.move(goal);
    }),
    Effect.sync(() => {
      MutableRef.set(
        done,
        Option.some({
          isPlaying: goal.isPlaying,
          said: MutableRef.get(latest).transport,
        }),
      );
    }),
  );
};

/**
 * Asks the Stage for one move of its Show at a time, so that the last one asked for is the last one it hears of: gives
 * what asks for another, which ends once the Stage has answered for it. What is asked for while it is busy becomes one
 * move, which is made of where the Show is by then. None reaches a Stage that has closed.
 */
export const useMoveQueue = (queue: MoveQueue) => {
  const latest = useLatest(queue);
  const done = useMutableRef(Option.none<DoneMove>());
  const waiting = useMutableRef(Option.none<ShowMove>());
  const turn = useMutableRef(Semaphore.makeUnsafe(1));

  const next = Effect.suspend(() => {
    const go = MutableRef.getAndSet(waiting, Option.none());

    if (Option.isNone(go) || !MutableRef.get(latest).isThere) {
      return Effect.void;
    }

    return askedFor(latest, done, go.value);
  });

  return (go: ShowMove): Effect.Effect<void> => {
    MutableRef.update(waiting, (before) => {
      return Option.some(after(before, go));
    });

    return MutableRef.get(turn).withPermits(1)(next);
  };
};
