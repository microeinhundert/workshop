import { makeMeter } from '@microeinhundert/harness-kit-shell-syntax';
import { Clock, Duration, Effect } from 'effect';

/**
 * The work reading and judging one line may cost, every reading of it together, in the units of a meter: it ends the
 * lines that would never end in time, the same ones on every machine, where a script of hundreds of commands takes a
 * tenth. The slowest lines found reach it after about two seconds on an M2 Max.
 */
const READING_WORK = 30_000_000;

/**
 * How long reading and judging one line may take, whatever it was counted to cost: the parser holds the event loop
 * meanwhile, so neither the Policy's own timeout of 10 s, past which it fails open, nor that of any other Policy can
 * end it. The time is looked at only between two steps of the work, so a reading ends up to one step after it (0.4 s
 * for the longest steps found on a busy M2 Max, 0.8 s at worst). The rest
 * of the 10 s is for what else the Policy asks, such as git, and for a machine under load.
 */
const READING_DEADLINE = Duration.toNanosUnsafe(Duration.seconds(3));

/**
 * The one meter everything done with a line takes from, started now: its parse, every reading of it and what judges
 * them. It measures by the monotonic clock, since the time of day may be set anew while a line is read.
 */
export const readingMeter = Clock.clockWith((clock) => {
  return Effect.sync(() => {
    const deadline = clock.monotonicTimeNanosUnsafe() + READING_DEADLINE;

    return makeMeter({
      isTimeUp: () => {
        return clock.monotonicTimeNanosUnsafe() >= deadline;
      },
      work: READING_WORK,
    });
  });
});
