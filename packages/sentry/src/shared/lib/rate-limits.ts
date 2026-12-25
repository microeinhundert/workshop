import { Array, DateTime, Duration, Function, Number, Option, pipe, Predicate, Result, Schema, String, Tuple } from 'effect';

import { type SentryDataCategory, SentryDataCategorySchema } from '#src/shared/lib/sentry-envelope.ts';

/**
 * The categories a rate limit can name, and `all` for a limit that names none.
 */
type RateLimitKey = 'all' | SentryDataCategory;

/**
 * Until when, on the monotonic clock ({@link RateLimitResponse}), Sentry refuses each category.
 */
export type RateLimits = { readonly [Key in RateLimitKey]?: Duration.Duration };

/**
 * The limits before Sentry has answered.
 */
export const NO_RATE_LIMITS: RateLimits = {};

/**
 * How long Sentry refuses a category when it does not say.
 */
const DEFAULT_RETRY_AFTER = Duration.seconds(60);

/**
 * The status Sentry answers a request with once it refuses it for a limit.
 */
const TOO_MANY_REQUESTS = 429;

/**
 * Text of decimal digits only, as a number of seconds is.
 */
const DIGITS = /^\d+$/u;

/**
 * What a response says about the limits, and when it arrived.
 */
interface RateLimitResponse {
  /**
   * The time of day, which a `Retry-After` that names a date is read against.
   */
  readonly date: DateTime.Utc;
  /**
   * The monotonic clock's reading, which the limits are counted from.
   */
  readonly now: Duration.Duration;
  readonly rateLimits: Option.Option<string>;
  readonly retryAfter: Option.Option<string>;
  readonly status: number;
}

/**
 * Whether a category, as a rate limit names it, is one this package sends.
 */
const isKnownCategory = Schema.is(SentryDataCategorySchema);

/**
 * The time a number of seconds lasts, or the default when the text is no number.
 */
const waitOfSeconds = (seconds: string) => {
  return pipe(
    Option.some(String.trim(seconds)),
    Option.filter((trimmed) => {
      return DIGITS.test(trimmed);
    }),
    Option.flatMap(Number.parse),
    Option.map(Duration.seconds),
    Option.getOrElse(Function.constant(DEFAULT_RETRY_AFTER)),
  );
};

/**
 * How long a `Retry-After` header waits: a number of seconds, or the time until an HTTP date.
 */
const waitOfRetryAfter = (retryAfter: string, date: DateTime.Utc) => {
  const trimmed = String.trim(retryAfter);

  if (DIGITS.test(trimmed)) {
    return waitOfSeconds(trimmed);
  }

  return pipe(
    DateTime.make(trimmed),
    Option.map((until) => {
      return Duration.max(Duration.zero, DateTime.distance(date, until));
    }),
    Option.getOrElse(Function.constant(DEFAULT_RETRY_AFTER)),
  );
};

/**
 * The keys and durations of one `X-Sentry-Rate-Limits` entry, `seconds:categories:scope…`.
 */
const limitsOfEntry = (entry: string): readonly (readonly [RateLimitKey, Duration.Duration])[] => {
  const fields = String.split(String.trim(entry), ':');

  const wait = waitOfSeconds(Option.getOrElse(Array.get(fields, 0), Function.constant('')));

  const named = pipe(Array.get(fields, 1), Option.getOrElse(Function.constant('')), String.split(';'), Array.filter(String.isNonEmpty));

  if (Array.isReadonlyArrayEmpty(named)) {
    return [Tuple.make<readonly [RateLimitKey, Duration.Duration]>('all', wait)];
  }

  return Array.filterMap(named, (category) => {
    if (!isKnownCategory(category)) {
      return Result.failVoid;
    }

    return Result.succeed(Tuple.make(category, wait));
  });
};

/**
 * Adds a limit, keeping the later end where one is already set.
 */
const extendLimit = (limits: RateLimits, [key, until]: readonly [RateLimitKey, Duration.Duration]): RateLimits => {
  return {
    ...limits,
    [key]: Duration.max(limits[key] ?? until, until),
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
      Array.reduce(limits, (current, [key, wait]) => {
        return extendLimit(current, [key, Duration.sum(response.now, wait)]);
      }),
    );
  }

  if (response.status !== TOO_MANY_REQUESTS) {
    return limits;
  }

  const wait = pipe(
    response.retryAfter,
    Option.map((retryAfter) => {
      return waitOfRetryAfter(retryAfter, response.date);
    }),
    Option.getOrElse(Function.constant(DEFAULT_RETRY_AFTER)),
  );

  return extendLimit(limits, ['all', Duration.sum(response.now, wait)]);
};

/**
 * Whether Sentry still refuses a category at a reading of the monotonic clock, by its own limit or one on every
 * category.
 */
export const isRateLimited = (limits: RateLimits, category: SentryDataCategory, now: Duration.Duration) => {
  return pipe(
    [limits[category], limits.all],
    Array.some((until) => {
      return Predicate.isNotUndefined(until) && Duration.isLessThan(now, until);
    }),
  );
};
