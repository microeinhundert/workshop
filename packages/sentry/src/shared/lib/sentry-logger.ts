import { Array, Effect, Formatter, Function, Logger, Match, Option, pipe, Predicate, References } from 'effect';

import { SentryClient } from '#src/shared/lib/sentry-client.ts';
import { SENTRY_INTERNAL_ANNOTATION } from '#src/shared/lib/sentry-internal.ts';
import { EVENT_LEVELS_BY_LOG_LEVEL, LOG_LEVELS_BY_LOG_LEVEL } from '#src/shared/lib/sentry-levels.ts';

/**
 * The text of one part of a log's message: a string as it is, any other value formatted.
 */
const logPartOf = Match.type<unknown>().pipe(
  Match.when(Predicate.isString, Function.identity<string>),
  Match.orElse((other) => {
    return Formatter.format(other);
  }),
);

/**
 * The text of a log's message: each part a string as it is, any other value formatted, joined by spaces.
 */
export const logBodyOf = (parts: readonly unknown[]) => {
  return pipe(parts, Array.map(logPartOf), Array.join(' '));
};

/**
 * A logger that records every log as a breadcrumb and, with `enableLogs`, sends it as a Sentry log; a log the package
 * writes about itself, annotated `sentry.internal`, is left out so it cannot loop.
 */
const makeSentryLogger = Effect.map(Effect.service(SentryClient), (holder) => {
  return Logger.make((options) => {
    const annotations = options.fiber.getRef(References.CurrentLogAnnotations);
    const client = holder.current();

    if (Option.isNone(client) || Predicate.hasProperty(annotations, SENTRY_INTERNAL_ANNOTATION)) {
      return;
    }

    const body = logBodyOf(Array.ensure(options.message));

    client.value.addBreadcrumb(options.fiber, {
      category: 'log',
      level: EVENT_LEVELS_BY_LOG_LEVEL.get(options.logLevel),
      message: body,
      timestamp: options.date.getTime() / 1000,
      type: 'default',
    });
    client.value.captureLog(options.fiber, LOG_LEVELS_BY_LOG_LEVEL.get(options.logLevel), body);
  });
});

/**
 * The client's logger beside the loggers already in place.
 */
export const layerLogger = Logger.layer([makeSentryLogger], {
  mergeWithExisting: true,
});
