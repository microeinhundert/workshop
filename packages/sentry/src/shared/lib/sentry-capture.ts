import { Array, Cause, type Duration, Effect, ErrorReporter, Function, Option, pipe, Predicate } from 'effect';

import { askedSeverity } from '#src/shared/lib/asked-severity.ts';
import type { SentryBreadcrumbInput } from '#src/shared/lib/sentry-breadcrumbs.ts';
import { currentClient, type SentryClientPort } from '#src/shared/lib/sentry-client.ts';
import type { SentryEventDraft } from '#src/shared/lib/sentry-event-builder.ts';
import type { SentryException, SentryLevel, SentryMechanism } from '#src/shared/lib/sentry-event.ts';
import { exceptionsOfCause } from '#src/shared/lib/sentry-exception.ts';
import type { SentryEventId } from '#src/shared/lib/sentry-ids.ts';
import { EVENT_LEVELS_BY_SEVERITY } from '#src/shared/lib/sentry-levels.ts';
import type { SentryEventHint } from '#src/shared/lib/sentry-options.ts';

/**
 * The mechanism of an exception the program captured itself.
 */
const CAPTURED_MECHANISM: SentryMechanism = {
  handled: true,
  type: 'generic',
};

/**
 * The hint of a message or of an event built elsewhere, which no cause or error explains.
 */
const MESSAGE_HINT: SentryEventHint = {
  cause: Option.none(),
  error: Option.none(),
  severity: Option.none(),
};

/**
 * Runs a capture with the client and the running fiber; without a client it does nothing and answers `none`.
 */
const withClient = <Value>(capture: (client: SentryClientPort, fiber: Parameters<SentryClientPort['addBreadcrumb']>[0]) => Option.Option<Value>) => {
  return Effect.flatMap(currentClient, (client) => {
    return Effect.withFiber((fiber) => {
      return Effect.succeed(
        Option.flatMap(client, (sentry) => {
          return capture(sentry, fiber);
        }),
      );
    });
  });
};

/**
 * What an event of a cause is decided by: the cause, the first error Effect makes of it and the severity its failure
 * asks for.
 */
const hintOfCause = (cause: Cause.Cause<unknown>): SentryEventHint => {
  const squashed = Cause.squash(cause);

  return {
    cause: Option.some(cause),
    error: cause.pipe(Cause.prettyErrors, Array.head),
    severity: Option.liftPredicate(squashed, Predicate.isObject).pipe(
      Option.flatMap((error) => {
        return askedSeverity(cause, ErrorReporter.getSeverity(error));
      }),
    ),
  };
};

/**
 * The event of a chain of exceptions, at the level the hint's severity asks for.
 */
export const draftOfExceptions = (values: readonly SentryException[], hint: SentryEventHint): SentryEventDraft => {
  return {
    exception: {
      values,
    },
    level: pipe(
      hint.severity,
      Option.map((severity) => {
        return EVENT_LEVELS_BY_SEVERITY.get(severity);
      }),
      Option.getOrElse(Function.constant<SentryLevel>('error')),
    ),
  };
};

/**
 * The event of a cause's first failure, else its first defect, at the level its severity asks for; nothing for a
 * cause of interruptions only.
 */
const draftOfCause = (cause: Cause.Cause<unknown>, mechanism: SentryMechanism, hint: SentryEventHint) => {
  return Option.map(exceptionsOfCause(cause, mechanism), (values) => {
    return draftOfExceptions(values, hint);
  });
};

/**
 * Captures a cause as an error event: its first failure, else its first defect, with the errors it links to. Answers
 * the id of the event sent, or `none` when there is no client, the cause holds only interruptions, or sampling or
 * `beforeSend` dropped it.
 */
export const captureCause = (cause: Cause.Cause<unknown>): Effect.Effect<Option.Option<SentryEventId>> => {
  return withClient((client, fiber) => {
    const hint = hintOfCause(cause);

    return Option.flatMap(draftOfCause(cause, CAPTURED_MECHANISM, hint), (draft) => {
      return client.captureEvent(fiber, draft, hint);
    });
  });
};

/**
 * Captures any value as an error event, as the official SDK's `captureException` does.
 */
export const captureException = (cause: unknown) => {
  return captureCause(Cause.die(cause));
};

/**
 * An event built outside the program, such as one a browser reported: its exceptions, with their frames as given, or
 * its message, at the `error` level unless it names one.
 */
export type SentryEventInput = Partial<SentryEventDraft>;

/**
 * Captures an event built elsewhere, as the official SDK's `captureEvent` does, with the scope of the running fiber.
 */
export const captureEvent = (event: SentryEventInput): Effect.Effect<Option.Option<SentryEventId>> => {
  return withClient((client, fiber) => {
    return client.captureEvent(
      fiber,
      {
        level: 'error',
        ...event,
      },
      MESSAGE_HINT,
    );
  });
};

/**
 * Captures a message as an event at a level, `info` unless given.
 */
export const captureMessage = (message: string, level: SentryLevel = 'info'): Effect.Effect<Option.Option<SentryEventId>> => {
  return withClient((client, fiber) => {
    return client.captureEvent(
      fiber,
      {
        level,
        message: {
          formatted: message,
        },
      },
      MESSAGE_HINT,
    );
  });
};

/**
 * Records a breadcrumb for the events captured after it in the same isolation scope, stamped with the current time
 * unless it has a timestamp.
 */
export const addBreadcrumb = (breadcrumb: SentryBreadcrumbInput): Effect.Effect<void> => {
  return Effect.asVoid(
    withClient((client, fiber) => {
      client.addBreadcrumb(fiber, breadcrumb);

      return Option.none();
    }),
  );
};

/**
 * Sends the logs collected so far and waits up to a timeout for every envelope in flight; answers whether all of them
 * were sent in time, `true` without a client.
 */
export const flush = (timeout: Duration.Input): Effect.Effect<boolean> => {
  return Effect.flatMap(
    currentClient,
    Option.match({
      onNone: Function.constant(Effect.succeed(true)),
      onSome: (client) => {
        return client.flush(timeout);
      },
    }),
  );
};
