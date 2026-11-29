import { Array, Duration, Effect, Option, Ref, Schedule, Semaphore } from 'effect';

/**
 * Permit that admits one image decoder or renderer per isolate at a time.
 * Codecs hold whole bitmaps in memory, so running them one by one keeps the aggregate within the Worker limit.
 */
const CODEC_PERMIT = Semaphore.makeUnsafe(1);

/**
 * The tickets of the requests that wait for the codec permit or hold it: the number the next request draws, and the
 * tickets still in line, oldest first.
 */
interface PermitLine {
  readonly next: number;
  readonly waiting: readonly number[];
}

/**
 * The line of requests for {@link CODEC_PERMIT}, shared by every request of the isolate like the permit itself.
 */
const PERMIT_LINE = Ref.makeUnsafe<PermitLine>({
  next: 0,
  waiting: [],
});

/**
 * How long a request waits for the codec work of other requests before it gives up.
 */
const MAX_PERMIT_WAIT = Duration.seconds(10);

/**
 * How often a waiting request checks whether the permit is free again.
 */
const PERMIT_CHECK_INTERVAL = Duration.millis(50);

/**
 * How often a waiting request checks for the permit, until {@link MAX_PERMIT_WAIT} has passed.
 */
const PERMIT_CHECKS = Schedule.max([Schedule.spaced(PERMIT_CHECK_INTERVAL), Schedule.during(MAX_PERMIT_WAIT)]);

/**
 * Draws the next ticket and puts it at the end of the line.
 */
const drawTicket = Ref.modify(PERMIT_LINE, (line) => {
  return [
    line.next,
    {
      next: line.next + 1,
      waiting: Array.append(line.waiting, line.next),
    },
  ];
});

/**
 * Takes `ticket` out of the line, wherever it stands in it.
 */
const leaveLine = (ticket: number) => {
  return Ref.update(PERMIT_LINE, (line) => {
    return {
      next: line.next,
      waiting: Array.filter(line.waiting, (waiting) => {
        return waiting !== ticket;
      }),
    };
  });
};

/**
 * Whether `ticket` is the oldest one still in the line.
 */
const isFirstInLine = (ticket: number) => {
  return Effect.map(Ref.get(PERMIT_LINE), (line) => {
    return Option.contains(Array.head(line.waiting), ticket);
  });
};

/**
 * One check of the request holding `ticket`: runs `work` under the permit when the ticket is first in line and the
 * permit is free, and leaves it unrun otherwise.
 */
const checkInLine = <Value, Failure, Requirements>(ticket: number, work: Effect.Effect<Value, Failure, Requirements>) => {
  return Effect.flatMap(isFirstInLine(ticket), (first) => {
    if (!first) {
      return Effect.succeedNone;
    }

    return CODEC_PERMIT.withPermitsIfAvailable(1)(work);
  });
};

/**
 * Runs codec work while holding the isolate's codec permit. The permit is shared by every request of the isolate, and
 * a waiting request checks for it on its own timer every {@link PERMIT_CHECK_INTERVAL} instead of waiting to be woken:
 * workerd drops work that one request schedules for another once the scheduling request has answered, so a waiter
 * woken by the request releasing the permit would never resume. Requests take the permit in the order they asked for
 * it: each draws a ticket, checks for the permit only while its ticket is the oldest in {@link PERMIT_LINE}, and
 * leaves the line once it ran the work, gave up or was interrupted, so a request that arrives later never takes the
 * permit ahead of one that has waited longer. The wait is bounded by the waiting request: once a check finds the
 * permit taken, or the request not yet first in line, after {@link MAX_PERMIT_WAIT}, the work is not started and the
 * effect fails with the caller's `busy` failure.
 */
export const withCodecPermit = <Busy>(busy: () => Busy) => {
  return Effect.fnUntraced(function* <Value, Failure, Requirements>(work: Effect.Effect<Value, Failure, Requirements>) {
    const result = yield* Effect.acquireUseRelease(
      drawTicket,
      (ticket) => {
        return checkInLine(ticket, work).pipe(
          Effect.repeat({
            schedule: PERMIT_CHECKS,
            until: Option.isSome,
          }),
        );
      },
      leaveLine,
    );

    if (Option.isNone(result)) {
      return yield* Effect.fail(busy());
    }

    return result.value;
  });
};
