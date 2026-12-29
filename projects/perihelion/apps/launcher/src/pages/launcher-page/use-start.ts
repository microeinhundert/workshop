import { Effect, Function, Option } from 'effect';
import { useCallback, useEffect, useState } from 'react';

import { StageLimits } from '#src/features/playback/model/stage-limits.ts';
import type { CommandForm } from '#src/pages/launcher-page/launcher-commands.ts';
import type { CommandSender } from '#src/pages/launcher-page/use-command.ts';

/**
 * Waits as long as the Stage has to tell of a Show once it has taken the command. It does so with its next push, a
 * tenth of a second and a frame later. The rest is for a frame that takes seconds, and as long as the Launcher gives a
 * running Stage to answer at all: a start that is sent again too early would start the Show anew.
 */
export const TELLING_WAIT = Effect.flatMap(StageLimits, ({ answer }) => {
  return Effect.sleep(answer);
});

/**
 * What the page says once that has passed, in two lines as `refusalWords` has them.
 */
const NOT_STARTED: readonly string[] = ['The Stage hasn’t started the Show. Try again,', 'or close the Stage and start it again.'];

/**
 * How the last start stands: none is under way, the Stage has yet to tell of its Show, or it has not told in time.
 */
type StartPhase = 'idle' | 'late' | 'starting';

/**
 * What the Show is started with.
 */
export interface StartSenders {
  readonly commands: CommandSender;
  /**
   * Whether the Stage waits at the beginning of its Show, where the page asks.
   */
  readonly isAsked: boolean;
}

/**
 * Starts the Show, and says how that stands.
 */
export interface StartControl {
  /**
   * Whether the Show was started and the Stage has not told of it yet.
   */
  readonly isStarting: boolean;
  /**
   * What to say of a Stage that took the command and told of no Show.
   */
  readonly lateness: CommandSender['refusal'];
  readonly start: (form: CommandForm) => void;
}

/**
 * Notes that the Stage is late, unless it has told of the Show meanwhile.
 */
const lateAfter = (phase: StartPhase): StartPhase => {
  if (phase !== 'starting') {
    return phase;
  }

  return 'late';
};

/**
 * Runs the wait while it is due, from its beginning each time, and does then what follows it.
 */
const useWait = (isDue: boolean, wait: Effect.Effect<void>, onOver: () => void) => {
  useEffect(() => {
    const waiting = new AbortController();

    if (isDue) {
      Effect.runFork(Effect.andThen(wait, Effect.sync(onOver)), {
        signal: waiting.signal,
      });
    }

    return () => {
      waiting.abort();
    };
  }, [isDue, onOver, wait]);
};

/**
 * Starts the Show once. The Stage takes the command before it tells what it does, and one more
 * in between would start the Show anew, so none is sent until the page has left its question,
 * the start has failed or the Stage has had its time, which is as long as the wait takes.
 */
export const useStart = ({ commands: { isBusy, refusal, send }, isAsked }: StartSenders, wait: Effect.Effect<void>): StartControl => {
  const [phase, setPhase] = useState<StartPhase>('idle');
  const isStarting = phase === 'starting';
  const isFailed = !isBusy && Option.isSome(refusal);

  // React renders again at once, before it shows anything of this render.
  if (phase !== 'idle' && (isFailed || !isAsked)) {
    setPhase('idle');
  }

  const giveUp = useCallback(() => {
    setPhase(lateAfter);
  }, []);

  useWait(isStarting && !isBusy, wait, giveUp);

  return {
    isStarting,
    lateness: Option.filter(Option.some(NOT_STARTED), Function.constant(phase === 'late')),
    start: (form) => {
      // Enter comes here too, which no button holds back.
      if (!isBusy && !isStarting) {
        setPhase('starting');
        void send(form);
      }
    },
  };
};
