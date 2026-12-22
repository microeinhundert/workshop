import { makeMeter } from '@microeinhundert/harness-kit-shell-syntax';
import { Clock, Duration, Effect } from 'effect';

/**
 * The work reading and judging one line may cost, both readings together, in the units of a meter (about 30 ns): about
 * a second and a half of a processor at the worst line found, where a script of hundreds of commands takes a tenth.
 */
const READING_WORK = 30_000_000;

/**
 * How long reading and judging one line may take, whatever it was counted to cost: the parser holds the event loop
 * meanwhile, so neither the Policy's own timeout of 10 s, past which it fails open, nor that of any other Policy can
 * end it. It leaves the rest of those 10 s to git, which the Policy asks first, and to a machine under load.
 */
const READING_DEADLINE = Duration.seconds(3);

/**
 * The one meter everything done with a line takes from, started now: its parse, both readings of it and their
 * judgement.
 */
export const readingMeter = Clock.clockWith((clock) => {
  return Effect.sync(() => {
    const deadline = clock.currentTimeMillisUnsafe() + Duration.toMillis(READING_DEADLINE);

    return makeMeter({
      isTimeUp: () => {
        return clock.currentTimeMillisUnsafe() >= deadline;
      },
      work: READING_WORK,
    });
  });
});
