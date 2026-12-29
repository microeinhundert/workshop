import { thrownError, thrownText } from '@microeinhundert/effect-kit';
import { Effect, flow, Function, MutableRef, Option, pipe, Predicate, String, Struct } from 'effect';
import { HttpClient, HttpClientRequest } from 'effect/http';
import { isRouteErrorResponse } from 'react-router';

import { MESSAGE_LENGTH, MOST_PAGE_FAULTS, NAME_LENGTH, type PageFault, STACK_LENGTH } from '#src/features/reports/model/page-fault.ts';

/**
 * The stack of an error, none where it has none or an empty one and where a look at it throws.
 */
const stackOf = flow(
  Option.liftThrowable((cause: unknown) => {
    return pipe(cause, Option.liftPredicate(Predicate.hasProperty('stack')), Option.map(Struct.get('stack')), Option.filter(Predicate.isString), Option.filter(String.isNonEmpty));
  }),
  Option.flatten,
);

/**
 * Whether an error came from the main program, which has reported it: an answer with an error status, or an error
 * React Router sent in place of the one it caught there, which it takes the stack from.
 */
const isReportedAlready = (cause: unknown) => {
  if (isRouteErrorResponse(cause)) {
    return true;
  }

  return Option.isSome(thrownError(cause)) && Option.isNone(stackOf(cause));
};

/**
 * What the page tells of something that was thrown, no longer than the main program takes.
 */
const faultOf = (cause: unknown): PageFault => {
  const { message, name } = Option.getOrElse(thrownError(cause), () => {
    return {
      message: thrownText(cause),
      name: 'Error',
    };
  });

  return {
    message: String.takeLeft(message, MESSAGE_LENGTH),
    name: String.takeLeft(name, NAME_LENGTH),
    stack: pipe(stackOf(cause), Option.getOrElse(Function.constant('')), String.takeLeft(STACK_LENGTH)),
  };
};

/**
 * Makes what tells the main program of the errors of the page:
 * of each once, however many hear of it, and only of so many.
 */
export const pageFaultReporter = (send: (fault: PageFault) => void) => {
  const seen = new WeakSet();
  const count = MutableRef.make(0);

  return (cause: unknown): void => {
    if (Predicate.isObjectOrArray(cause)) {
      if (seen.has(cause)) {
        return;
      }

      seen.add(cause);
    }

    if (!isReportedAlready(cause) && MutableRef.getAndIncrement(count) < MOST_PAGE_FAULTS) {
      send(faultOf(cause));
    }
  };
};

/**
 * Sends an error of the page to the main program. One that cannot be sent is no error of the page's again.
 */
export const sendPageFault = Effect.fnUntraced(function* (fault: PageFault) {
  const httpClient = yield* HttpClient.HttpClient;

  yield* httpClient.execute(HttpClientRequest.post('/reports/page-fault').pipe(HttpClientRequest.bodyUrlParams(fault)));
}, Effect.ignore);
