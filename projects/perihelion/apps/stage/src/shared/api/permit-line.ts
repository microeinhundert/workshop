import { Array, Context, type Duration, Effect, Option, Predicate, Ref } from 'effect';

import { leaveLine, type OtherRequest, otherRequests, type Place, placeOf, raisePermit, type RequestLine, withdrawPermit, writeTicket } from '#src/shared/api/permit-requests.ts';

/**
 * A fair permit line across the processes of one host (docs/conventions.md): a folder in which every request has files
 * of its own, a ticket from its arrival on and a permit while it runs, named so that they sort in order of arrival and
 * no two requests share a name; how often a waiting request looks at the line, how long it waits at most, and how many
 * run at once. A request stays on the line while its process lives, and after it while its work still runs, so the
 * files of one that is gone are passed over and removed, and a host that slept keeps its line as it was, which a time
 * its holders last wrote could not.
 *
 * `tooling/models/PermitLine.tla` is a model of its protocol, and names what it leaves out.
 */
export interface PermitLine extends RequestLine {
  readonly checkInterval: Duration.Duration;
  readonly maximumWait: Duration.Duration;
  readonly permits: number;
}

/**
 * The name of the request whose turn it is, which its work marks the programs it starts with, so that they can be told
 * to be its own once its process is gone; none for work that waited for no turn.
 */
export const CurrentTurn = Context.Reference<Option.Option<string>>('@microeinhundert/perihelion-stage/shared/api/permit-line/CurrentTurn', {
  defaultValue: Option.none,
});

/**
 * A request for a permit: who holds it, as the requests behind it read it; the failure when the wait is over the line's
 * limit, given the holders ahead; and what to do once, when the request has to wait, given the holders ahead.
 */
interface PermitRequest<Busy> {
  readonly busy: (ahead: readonly string[]) => Busy;
  readonly holder: string;
  readonly onQueued: (ahead: readonly string[]) => Effect.Effect<void>;
}

/**
 * Whether another request has a permit raised.
 */
const hasPermit = (request: OtherRequest) => {
  return request.hasPermit;
};

/**
 * The holders of requests.
 */
const holdersOf = (requests: readonly OtherRequest[]) => {
  return Array.map(requests, ({ holder }) => {
    return holder;
  });
};

/**
 * The requests ahead of the request on the line, those with a permit first, whenever they arrived, then those that
 * arrived before it.
 */
const requestsAhead = Effect.fnUntraced(function* (line: PermitLine, place: Place) {
  const others = yield* otherRequests(line, place);

  const earlier = Array.filter(Array.filter(others, Predicate.not(hasPermit)), ({ name }) => {
    return name < place.name;
  });

  return [...Array.filter(others, hasPermit), ...earlier];
});

/**
 * Raises the request's permit and looks at the line again, since another may have done the same meanwhile: the turn is
 * its own where fewer others than permits have one raised, and otherwise it takes its permit back, for the next look.
 * Of requests that ran together, the last to look again would have seen the permits of all the others, so no more ever
 * run than there are permits.
 */
const takeTurn = Effect.fnUntraced(function* (line: PermitLine, place: Place) {
  yield* raisePermit(line.folder, place);

  const others = yield* otherRequests(line, place);
  const running = Array.filter(others, hasPermit);
  const isTaken = Array.length(running) < line.permits;

  if (!isTaken) {
    yield* withdrawPermit(line.folder, place);
  }

  return {
    ahead: holdersOf(running),
    isTaken,
  };
});

/**
 * Looks at the line and takes the request's turn ({@link takeTurn}) where fewer requests are ahead than the line has
 * permits: answers the holders ahead and whether it took it. It may be interrupted at any point but in the middle of a
 * write: whatever it wrote by then, the request takes with it as it leaves the line.
 */
const checkTurn = Effect.fnUntraced(function* (line: PermitLine, place: Place) {
  yield* writeTicket(line.folder, place);

  const ahead = yield* requestsAhead(line, place);

  if (Array.length(ahead) >= line.permits) {
    return {
      ahead: holdersOf(ahead),
      isTaken: false,
    };
  }

  return yield* takeTurn(line, place);
});

/**
 * Waits for the request's turn, looking at the line on its interval until it took it. Tells the request it waits, once,
 * and fails with the request's busy failure, given the holders its last look found ahead, where its turn has not come
 * within the line's maximum wait.
 */
const awaitTurn = Effect.fnUntraced(function* <Busy>(line: PermitLine, place: Place, request: PermitRequest<Busy>) {
  const first = yield* checkTurn(line, place);

  if (first.isTaken) {
    return;
  }

  yield* request.onQueued(first.ahead);

  const lastAhead = yield* Ref.make(first.ahead);

  const turn = yield* checkTurn(line, place).pipe(
    Effect.tap(({ ahead }) => {
      return Ref.set(lastAhead, ahead);
    }),
    Effect.delay(line.checkInterval),
    Effect.repeat({
      until: ({ isTaken }) => {
        return isTaken;
      },
    }),
    Effect.timeoutOption(line.maximumWait),
  );

  if (Option.isNone(turn)) {
    const ahead = yield* Ref.get(lastAhead);

    return yield* Effect.fail(request.busy(ahead));
  }
});

/**
 * Runs the work once it is the request's turn on the line, in order of arrival among the processes of the host, and
 * takes the request off the line however the work ends. The work reads the name of its turn in {@link CurrentTurn}.
 * Fails with the request's busy failure where its turn does not come within the line's maximum wait, and with
 * `EngineLineUnusable` where the line's folder cannot be read or written.
 */
export const withPermit = <Busy>(line: PermitLine, request: PermitRequest<Busy>) => {
  return <Value, Failure, Requirements>(work: Effect.Effect<Value, Failure, Requirements>) => {
    return Effect.acquireUseRelease(
      placeOf(request.holder),
      (place) => {
        return Effect.andThen(awaitTurn(line, place, request), Effect.provideService(work, CurrentTurn, Option.some(place.name)));
      },
      (place) => {
        return Effect.ignore(leaveLine(line.folder, place));
      },
    );
  };
};
