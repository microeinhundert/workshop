import { Array, type Duration, Effect, Option, Schedule } from 'effect';

import type { Place } from '#src/shared/api/permit-files.ts';
import { leaveLine, linePermits, takePermit } from '#src/shared/api/permit-slots.ts';
import { liveTickets, placeOf, writeTicket } from '#src/shared/api/permit-tickets.ts';

/**
 * A fair permit line across the processes of one host (docs/conventions.md): a folder with a ticket per waiting or
 * running request, in order of arrival, and a file per permit held, which a request takes once no more waiting tickets
 * are ahead of it than permits are free; how often a waiting request checks its place and how long it waits at most. A
 * ticket or permit stays live while its process does, so a killed process's files are passed over and removed, and a
 * host that slept keeps its line as it was, which a time its holders last wrote could not.
 */
export interface PermitLine {
  readonly checkInterval: Duration.Duration;
  readonly folder: string;
  readonly maximumWait: Duration.Duration;
  readonly permits: number;
}

/**
 * A request for a permit: who holds the ticket, as the requests behind it read it; the failure when the wait is over
 * the line's limit, given the holders ahead; and what to do once, when the request has to wait, given the holders
 * ahead.
 */
interface PermitRequest<Busy> {
  readonly busy: (ahead: readonly string[]) => Busy;
  readonly holder: string;
  readonly onQueued: (ahead: readonly string[]) => Effect.Effect<void>;
}

/**
 * The line as a request sees it: the holders ahead of it, those with a permit first, and the free slot it may take,
 * none while as many waiting tickets are ahead of it as permits are free.
 */
interface View {
  readonly ahead: readonly string[];
  readonly slot: Option.Option<string>;
}

/**
 * Looks at the line from the request's place, writing its ticket first.
 */
const viewFrom = Effect.fnUntraced(function* (line: PermitLine, place: Place) {
  yield* writeTicket(line.folder, place);

  const tickets = yield* liveTickets(line.folder);
  const permits = yield* linePermits(line.folder, line.permits);

  const waiting = Array.filter(
    Array.takeWhile(tickets, ({ name }) => {
      return name !== place.name;
    }),
    ({ name }) => {
      return !Array.some(permits.held, ({ ticket }) => {
        return ticket === name;
      });
    },
  );

  const view: View = {
    ahead: Array.map([...permits.held, ...waiting], ({ holder }) => {
      return holder;
    }),
    slot: Array.get(permits.free, waiting.length),
  };

  return view;
});

/**
 * Checks the request's place and takes the free slot it may take; answers the holders ahead and whether it took one.
 */
const checkTurn = Effect.fnUntraced(function* (line: PermitLine, place: Place) {
  const view = yield* viewFrom(line, place);

  if (Option.isNone(view.slot)) {
    return {
      ahead: view.ahead,
      taken: false,
    };
  }

  return {
    ahead: view.ahead,
    taken: yield* takePermit(line.folder, view.slot.value, place),
  };
});

/**
 * Waits for the request's turn, checking its place on the line's interval until it took a permit. Tells the request it
 * waits, once, and fails with the request's busy failure where it has taken none within the line's maximum wait.
 */
const awaitTurn = Effect.fnUntraced(function* <Busy>(line: PermitLine, place: Place, request: PermitRequest<Busy>) {
  const first = yield* checkTurn(line, place);

  if (first.taken) {
    return;
  }

  yield* request.onQueued(first.ahead);

  const turn = yield* checkTurn(line, place).pipe(
    Effect.repeat({
      schedule: Schedule.spaced(line.checkInterval),
      until: ({ taken }) => {
        return taken;
      },
    }),
    Effect.timeoutOption(line.maximumWait),
  );

  if (Option.isNone(turn)) {
    const view = yield* viewFrom(line, place);

    return yield* Effect.fail(request.busy(view.ahead));
  }
});

/**
 * Runs the work once the request holds a permit of the line, in order of arrival among the processes of the host, and
 * gives up its place however the work ends. Fails with the request's busy failure where its turn does not come within
 * the line's maximum wait, and with `EngineLineUnusable` where the line's folder cannot be read or written.
 */
export const withPermit = <Busy>(line: PermitLine, request: PermitRequest<Busy>) => {
  return Effect.fnUntraced(function* <Value, Failure, Requirements>(work: Effect.Effect<Value, Failure, Requirements>) {
    const place = yield* placeOf(request.holder);
    const leave = Effect.ignore(leaveLine(line.folder, line.permits, place));

    return yield* awaitTurn(line, place, request).pipe(Effect.andThen(work), Effect.ensuring(leave));
  });
};
