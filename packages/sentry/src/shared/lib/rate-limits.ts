import { Array, DateTime, Duration, Function, Number, Option, pipe, Predicate, Result, Schema, String, Tuple } from 'effect';

import { type SentryDataCategory, SentryDataCategorySchema } from '#src/shared/lib/sentry-envelope.ts';

/**
 * The categories a rate limit can name, and `all` for a limit that names none.
 */
type RateLimitKey = 'all' | SentryDataCategory;

/**
 * Until when, in milliseconds since the epoch, Sentry refuses each category.
 */
export type RateLimits = { readonly [Key in RateLimitKey]?: number };

/**
 * The limits before Sentry has answered.
 */
export const NO_RATE_LIMITS: RateLimits = {};

/**
 * How long Sentry refuses a category when it does not say.
 */
const DEFAULT_RETRY_AFTER = Duration.seconds(60);

/**
 * The milliseconds of the default wait, for a limit Sentry does not time.
 */
const defaultRetryAfterMillis = () => {
  return Duration.toMillis(DEFAULT_RETRY_AFTER);
};

/**
 * The status Sentry answers a request with once it refuses it for a limit.
 */
const TOO_MANY_REQUESTS = 429;

/**
 * Text of decimal digits only, as a number of seconds is.
 */
const DIGITS = /^\d+$/u;

/**
 * What a response says about the limits.
 */
export interface RateLimitResponse {
  readonly now: number;
  readonly rateLimits: Option.Option<string>;
  readonly retryAfter: Option.Option<string>;
  readonly status: number;
}

/**
 * Whether a category, as a rate limit names it, is one this package sends.
 */
const isKnownCategory = Schema.is(SentryDataCategorySchema);

/**
 * The milliseconds of a number of seconds, or the default when the text is no number.
 */
const millisOfSeconds = (seconds: string) => {
  return pipe(
    Option.some(String.trim(seconds)),
    Option.filter((trimmed) => {
      return DIGITS.test(trimmed);
    }),
    Option.flatMap(Number.parse),
    Option.map((value) => {
      return Duration.toMillis(Duration.seconds(value));
    }),
    Option.getOrElse(defaultRetryAfterMillis),
  );
};

/**
 * The milliseconds a `Retry-After` header waits: a number of seconds, or the time until an HTTP date.
 */
const millisOfRetryAfter = (retryAfter: string, now: number) => {
  const trimmed = String.trim(retryAfter);

  if (DIGITS.test(trimmed)) {
    return millisOfSeconds(trimmed);
  }

  return pipe(
    DateTime.make(trimmed),
    Option.map((date) => {
      return Number.max(0, DateTime.toEpochMillis(date) - now);
    }),
    Option.getOrElse(defaultRetryAfterMillis),
  );
};

/**
 * The keys and durations of one `X-Sentry-Rate-Limits` entry, `seconds:categories:scope…`.
 */
const limitsOfEntry = (entry: string): readonly (readonly [RateLimitKey, number])[] => {
  const fields = String.split(String.trim(entry), ':');

  const millis = millisOfSeconds(Option.getOrElse(Array.get(fields, 0), Function.constant('')));

  const named = pipe(Array.get(fields, 1), Option.getOrElse(Function.constant('')), String.split(';'), Array.filter(String.isNonEmpty));

  if (Array.isReadonlyArrayEmpty(named)) {
    return [Tuple.make<readonly [RateLimitKey, number]>('all', millis)];
  }

  return Array.filterMap(named, (category) => {
    if (!isKnownCategory(category)) {
      return Result.failVoid;
    }

    return Result.succeed(Tuple.make(category, millis));
  });
};

/**
 * Adds a limit, keeping the later end where one is already set.
 */
const extendLimit = (limits: RateLimits, [key, until]: readonly [RateLimitKey, number]): RateLimits => {
  return {
    ...limits,
    [key]: Number.max(limits[key] ?? 0, until),
  };
};

/**
 * The limits after a response: those `X-Sentry-Rate-Limits` names, or for a 429 without it, every category for its
 * `Retry-After`.
 */
export const updateRateLimits = (limits: RateLimits, response: RateLimitResponse): RateLimits => {
  if (Option.isSome(response.rateLimits)) {
    return pipe(
      String.split(response.rateLimits.value, ','),
      Array.filter((entry) => {
        return String.isNonEmpty(String.trim(entry));
      }),
      Array.flatMap(limitsOfEntry),
      Array.reduce(limits, (current, [key, millis]) => {
        return extendLimit(current, [key, response.now + millis]);
      }),
    );
  }

  if (response.status !== TOO_MANY_REQUESTS) {
    return limits;
  }

  const millis = pipe(
    response.retryAfter,
    Option.map((retryAfter) => {
      return millisOfRetryAfter(retryAfter, response.now);
    }),
    Option.getOrElse(defaultRetryAfterMillis),
  );

  return extendLimit(limits, ['all', response.now + millis]);
};

/**
 * Whether Sentry still refuses a category, by its own limit or one on every category.
 */
export const isRateLimited = (limits: RateLimits, category: SentryDataCategory, now: number) => {
  return pipe(
    [limits[category], limits.all],
    Array.some((until) => {
      return Predicate.isNotUndefined(until) && now < until;
    }),
  );
};
