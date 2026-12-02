import { Array, Clock, Duration, Effect, Function, Match, Option, Ref, Schedule } from 'effect';

/**
 * A request's place in a fair permit line: the number it drew, the monotonic clock's reading, in nanoseconds, when it
 * drew it, and whether a check of the request has found the ticket holding a permit.
 */
interface Ticket {
  readonly drawnAt: bigint;
  readonly held: boolean;
  readonly number: number;
}

/**
 * The tickets of the requests that wait for a permit or hold one: the number the next request draws, and the tickets
 * still in line, oldest first.
 */
interface Line {
  readonly next: number;
  readonly waiting: readonly Ticket[];
}

/**
 * The options of a fair permit line.
 */
export interface FairPermitLineOptions {
  /**
   * How often a waiting request checks whether it holds a permit.
   */
  readonly checkInterval: Duration.Duration;
  /**
   * How long a request waits for a permit, measured on the monotonic clock from the draw of its ticket, before it gives
   * up. A check that finds the request holding a permit runs its work whatever its age.
   */
  readonly maxWait: Duration.Duration;
  /**
   * How many requests run their work at once.
   */
  readonly permits: number;
  /**
   * The age past which a ticket that holds a permit no longer holds it, so a request whose fiber stopped running
   * without leaving the line blocks it only that long. It must exceed the longest a request waits plus the longest its
   * work runs. A ticket no check has found holding a permit leaves the line sooner, once it is older than the maximum
   * wait plus one check interval: a request that is still running has started its work or given up by then, so the
   * ticket belongs to a request whose fiber stopped running while it waited.
   */
  readonly staleAge: Duration.Duration;
}

/**
 * A fair permit line: requests run work in the order they asked for a permit, at most `permits` at a time.
 */
export interface FairPermitLine {
  /**
   * Runs work once the request's ticket is among the first `permits` of the line, failing with `busy()` when the wait
   * outlasts the line's maximum wait. The request leaves the line once it ran the work, gave up or was interrupted.
   */
  readonly withPermit: <Busy>(busy: () => Busy) => <Value, Failure, Requirements>(work: Effect.Effect<Value, Failure, Requirements>) => Effect.Effect<Value, Busy | Failure, Requirements>;
}

/**
 * The state a check of a ticket found: still waiting, holding a permit, or past the maximum wait.
 */
type Standing = 'gave-up' | 'holding' | 'waiting';

/**
 * A line's options with the state of its tickets.
 */
export interface PermitLine {
  readonly options: FairPermitLineOptions;
  readonly state: Ref.Ref<Line>;
}

/**
 * The tickets still in line at a reading of the monotonic clock, in nanoseconds, once the stale ones are dropped.
 */
interface Reading {
  readonly now: bigint;
  readonly waiting: readonly Ticket[];
}

/**
 * Work to run under a permit with the failure to give when the wait runs out.
 */
interface Request<Value, Failure, Requirements, Busy> {
  readonly busy: () => Busy;
  readonly work: Effect.Effect<Value, Failure, Requirements>;
}

/**
 * Draws the next ticket of `line`, stamped with the monotonic clock, and puts it at the end of the line. A request that
 * draws one and never checks it, as one whose fiber stopped running without leaving the line, leaves its ticket to age
 * out; the tests of that aging draw such tickets.
 */
export const drawTicket = ({ state }: PermitLine) => {
  return Effect.flatMap(Clock.monotonicTimeNanos, (drawnAt) => {
    return Ref.modify(state, (current) => {
      const ticket = {
        drawnAt,
        held: false,
        number: current.next,
      };

      return [
        ticket,
        {
          next: current.next + 1,
          waiting: Array.append(current.waiting, ticket),
        },
      ];
    });
  });
};

/**
 * Takes a ticket out of `line`, wherever it stands in it.
 */
const leaveLine = ({ state }: PermitLine) => {
  return ({ number }: Ticket) => {
    return Ref.update(state, (current) => {
      return {
        next: current.next,
        waiting: Array.filter(current.waiting, (waiting) => {
          return waiting.number !== number;
        }),
      };
    });
  };
};

/**
 * Judges `ticket` against a reading: it holds a permit when it is among the first `permits` tickets, and gives up when
 * it does not and is older than the maximum wait.
 */
const standingOf = (options: FairPermitLineOptions, ticket: Ticket, { now, waiting }: Reading): Standing => {
  const holding = Array.some(Array.take(waiting, options.permits), ({ number }) => {
    return number === ticket.number;
  });

  if (holding) {
    return 'holding';
  }

  if (Duration.isGreaterThan(Duration.nanos(now - ticket.drawnAt), options.maxWait)) {
    return 'gave-up';
  }

  return 'waiting';
};

/**
 * Whether a ticket still holds its place in line at `now`: one that holds a permit until its age passes the stale age,
 * and one that has only waited until its age passes the maximum wait plus a check interval.
 */
const isCurrent = ({ checkInterval, maxWait, staleAge }: FairPermitLineOptions, now: bigint) => {
  return ({ drawnAt, held }: Ticket) => {
    const limit = held ? staleAge : Duration.sum(maxWait, checkInterval);

    return Duration.isLessThanOrEqualTo(Duration.nanos(now - drawnAt), limit);
  };
};

/**
 * Marks the ticket numbered `number` as having held a permit.
 */
const markHeld = (waiting: readonly Ticket[], number: number) => {
  return Array.map(waiting, (ticket) => {
    if (ticket.number !== number) {
      return ticket;
    }

    return {
      ...ticket,
      held: true,
    };
  });
};

/**
 * Drops the stale tickets from `line` and judges `ticket`, both on one reading of the monotonic clock; a ticket found
 * holding a permit is marked, so it keeps its place until the stale age.
 */
const checkTicket = ({ options, state }: PermitLine, ticket: Ticket) => {
  return Effect.flatMap(Clock.monotonicTimeNanos, (now) => {
    return Ref.modify(state, (current) => {
      const waiting = Array.filter(current.waiting, isCurrent(options, now));

      const standing = standingOf(options, ticket, {
        now,
        waiting,
      });

      return [
        standing,
        {
          next: current.next,
          waiting: Match.value(standing).pipe(
            Match.when('holding', () => {
              return markHeld(waiting, ticket.number);
            }),
            Match.whenOr('gave-up', 'waiting', Function.constant(waiting)),
            Match.exhaustive,
          ),
        },
      ];
    });
  });
};

/**
 * One check of the request holding `ticket`: runs the work when the ticket holds a permit and fails with the request's
 * busy failure when it gave up. It leaves the work unrun and yields none while the ticket waits. A ticket keeps its
 * permit until the request leaves the line, so being among the first `permits` of the line is the permit.
 */
const checkInLine = <Value, Failure, Requirements, Busy>(line: PermitLine, ticket: Ticket, { busy, work }: Request<Value, Failure, Requirements, Busy>) => {
  return Effect.flatMap(checkTicket(line, ticket), (standing) => {
    return Match.value(standing).pipe(
      Match.when('gave-up', () => {
        return Effect.fail(busy());
      }),
      Match.when('waiting', () => {
        return Effect.succeedNone;
      }),
      Match.when('holding', () => {
        return Effect.asSome(work);
      }),
      Match.exhaustive,
    );
  });
};

/**
 * Runs the request's work once its ticket is among the first permits of `line`, checking on a timer of its own. The
 * check schedule never ends, so the repeat stops only on a check that ran the work or failed with the busy failure;
 * the typed `none` branch after it cannot happen at run time and only closes the repeat's `Option` result, which
 * `Effect.repeat` does not narrow, with the same busy failure.
 */
export const runInLine = Effect.fnUntraced(function* <Value, Failure, Requirements, Busy>(line: PermitLine, request: Request<Value, Failure, Requirements, Busy>) {
  const result = yield* Effect.acquireUseRelease(
    drawTicket(line),
    (ticket) => {
      return checkInLine(line, ticket, request).pipe(
        Effect.repeat({
          schedule: Schedule.spaced(line.options.checkInterval),
          until: Option.isSome,
        }),
      );
    },
    leaveLine(line),
  );

  if (Option.isNone(result)) {
    return yield* Effect.fail(request.busy());
  }

  return result.value;
});

/**
 * Builds an empty line with the given options.
 */
export const permitLine = (options: FairPermitLineOptions) => {
  return Effect.map(
    Ref.make<Line>({
      next: 0,
      waiting: [],
    }),
    (state): PermitLine => {
      return {
        options,
        state,
      };
    },
  );
};

/**
 * Builds an empty fair permit line. Waiting requests check for a permit on their own timer instead of waiting to be
 * woken: workerd drops work that one request schedules for another once the scheduling request has answered, so a
 * waiter woken by the request releasing the permit would never resume. Requests take permits in the order they asked
 * for them, so a request that arrives later never runs ahead of one that has waited longer. The line holds state in
 * memory, so build it once per isolate and share it between the requests whose work it limits.
 */
export const fairPermitLine = (options: FairPermitLineOptions) => {
  return Effect.map(permitLine(options), (line): FairPermitLine => {
    return {
      withPermit: (busy) => {
        return (work) => {
          return runInLine(line, {
            busy,
            work,
          });
        };
      },
    };
  });
};
