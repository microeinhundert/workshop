import { Array, Clock, Context, Duration, Effect, Layer, Option, Ref, Schedule } from 'effect';

/**
 * A request's place in the line for the codec permit: the number it drew and the monotonic clock's reading, in
 * nanoseconds, when it drew it.
 */
interface Ticket {
  readonly drawnAt: bigint;
  readonly number: number;
}

/**
 * The tickets of the requests that wait for the codec permit or hold it: the number the next request draws, and the
 * tickets still in line, oldest first.
 */
interface PermitLine {
  readonly next: number;
  readonly waiting: readonly Ticket[];
}

/**
 * How long a request waits for the codec work of other requests before it gives up.
 */
const MAX_PERMIT_WAIT = Duration.seconds(10);

/**
 * How often a waiting request checks whether the permit is free again.
 */
const PERMIT_CHECK_INTERVAL = Duration.millis(50);

/**
 * The longest a request spends under the permit on I/O: the cache check and the read of the whole original, which the
 * caller bounds with this duration. The largest original is 48 MiB, so five seconds allows a read at about 10 MiB/s,
 * far below what R2 serves within a data center, while a stalled read still frees the permit within the wait of the
 * requests behind it.
 */
export const MAX_PERMIT_IO = Duration.seconds(5);

/**
 * The longest codec work a request runs once it holds the permit: the default CPU time a Workers request may use, past
 * which the platform ends the request and its work with it. After the timed I/O step ({@link MAX_PERMIT_IO}) only CPU
 * work runs under the permit (decode, transform and encode of bytes already in memory); every write of storage
 * happens outside it. CPU time is not wall time, since awaits interleave the CPU work of other requests, so the
 * ticket age below assumes that the wall time of the work stays within this bound.
 */
const MAX_CODEC_WORK = Duration.seconds(30);

/**
 * The age past which a ticket no longer holds its place in line. A request that is still running has given up waiting
 * or finished its work by then: it waits {@link MAX_PERMIT_WAIT} and at most one more {@link PERMIT_CHECK_INTERVAL},
 * then spends at most {@link MAX_PERMIT_IO} on I/O and works at most {@link MAX_CODEC_WORK}. A ticket that old belongs
 * to a request whose fiber stopped running without leaving the line, such as one workerd dropped, and would otherwise
 * block every later request.
 */
const STALE_TICKET_AGE = Duration.sum(Duration.sum(Duration.sum(MAX_PERMIT_WAIT, PERMIT_CHECK_INTERVAL), MAX_PERMIT_IO), MAX_CODEC_WORK);

/**
 * How often a waiting request checks for the permit, until {@link MAX_PERMIT_WAIT} has passed.
 */
const PERMIT_CHECKS = Schedule.max([Schedule.spaced(PERMIT_CHECK_INTERVAL), Schedule.during(MAX_PERMIT_WAIT)]);

/**
 * Whether a ticket drawn at `drawnAt` still holds its place in line at `now`, both read from the monotonic clock.
 */
const isCurrent = (now: bigint) => {
  return ({ drawnAt }: Ticket) => {
    return Duration.isLessThanOrEqualTo(Duration.nanos(now - drawnAt), STALE_TICKET_AGE);
  };
};

/**
 * Draws the next ticket of `line` and puts it at the end of the line.
 */
const drawTicket = (line: Ref.Ref<PermitLine>) => {
  return Effect.flatMap(Clock.monotonicTimeNanos, (drawnAt) => {
    return Ref.modify(line, (current) => {
      return [
        current.next,
        {
          next: current.next + 1,
          waiting: Array.append(current.waiting, {
            drawnAt,
            number: current.next,
          }),
        },
      ];
    });
  });
};

/**
 * Takes `ticket` out of `line`, wherever it stands in it.
 */
const leaveLine = (line: Ref.Ref<PermitLine>) => {
  return (ticket: number) => {
    return Ref.update(line, (current) => {
      return {
        next: current.next,
        waiting: Array.filter(current.waiting, ({ number }) => {
          return number !== ticket;
        }),
      };
    });
  };
};

/**
 * Whether `ticket` is the oldest one still in `line`, once the stale tickets are dropped from it.
 */
const isFirstInLine = (line: Ref.Ref<PermitLine>, ticket: number) => {
  return Effect.flatMap(Clock.monotonicTimeNanos, (now) => {
    return Ref.modify(line, (current) => {
      const waiting = Array.filter(current.waiting, isCurrent(now));

      const first = Option.exists(Array.head(waiting), ({ number }) => {
        return number === ticket;
      });

      return [
        first,
        {
          next: current.next,
          waiting,
        },
      ];
    });
  });
};

/**
 * One check of the request holding `ticket`: runs `work` when the ticket is first in `line`, and leaves it unrun
 * otherwise. The ticket stays first in line until the request leaves it, so heading the line is the permit.
 */
const checkInLine = <Value, Failure, Requirements>(line: Ref.Ref<PermitLine>, ticket: number, work: Effect.Effect<Value, Failure, Requirements>) => {
  return Effect.flatMap(isFirstInLine(line, ticket), (first) => {
    if (!first) {
      return Effect.succeedNone;
    }

    return Effect.asSome(work);
  });
};

/**
 * Runs codec work once its ticket heads `line`, failing with the caller's `busy` failure when the wait outlasts
 * {@link MAX_PERMIT_WAIT}.
 */
const withPermit = (line: Ref.Ref<PermitLine>) => {
  return <Busy>(busy: () => Busy) => {
    return Effect.fnUntraced(function* <Value, Failure, Requirements>(work: Effect.Effect<Value, Failure, Requirements>) {
      const result = yield* Effect.acquireUseRelease(
        drawTicket(line),
        (ticket) => {
          return checkInLine(line, ticket, work).pipe(
            Effect.repeat({
              schedule: PERMIT_CHECKS,
              until: Option.isSome,
            }),
          );
        },
        leaveLine(line),
      );

      if (Option.isNone(result)) {
        return yield* Effect.fail(busy());
      }

      return result.value;
    });
  };
};

/**
 * Builds an empty line for the codec permit with the operations on it.
 */
const make = Effect.map(
  Ref.make<PermitLine>({
    next: 0,
    waiting: [],
  }),
  (line) => {
    return {
      withPermit: withPermit(line),
    };
  },
);

/**
 * The permit that admits one image decoder or renderer at a time. Codecs hold whole bitmaps in memory, so running them
 * one by one keeps the aggregate within the Worker limit; the application layer builds the permit once per isolate,
 * and every request shares it through the application's memo map.
 *
 * `withPermit(busy)` runs codec work under the permit. Under it runs a timed cache check and read of the original
 * ({@link MAX_PERMIT_IO}, which the caller bounds), then CPU-only work bounded by the Workers CPU limit
 * ({@link MAX_CODEC_WORK}); a caller writes storage outside it, and a request that waited checks the cache again once
 * it holds the permit, so it does not render what another request cached meanwhile. A waiting request checks for the permit on its own timer every {@link PERMIT_CHECK_INTERVAL} instead of waiting to be woken: workerd
 * drops work that one request schedules for another once the scheduling request has answered, so a waiter woken by
 * the request releasing the permit would never resume. Requests take the permit in the order they asked for it: each
 * draws a ticket, stamped with the monotonic clock, runs its work once its ticket is the oldest in line, and leaves
 * the line once it ran the work, gave up or was interrupted, so a request that arrives later never takes the permit
 * ahead of one that has waited longer. A ticket older than {@link STALE_TICKET_AGE} is dropped, so a request whose
 * fiber stopped running without leaving the line blocks it only that long. The wait is bounded by the waiting request:
 * once a check finds the request not yet first in line after {@link MAX_PERMIT_WAIT}, the work is not started and the
 * effect fails with the caller's `busy` failure.
 */
export class CodecPermit extends Context.Service<CodecPermit>()('@studio/site/shared/api/image-codec-permit/CodecPermit', {
  make,
}) {
  static readonly layer = Layer.effect(this, this.make);
}
