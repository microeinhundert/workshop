import { assert, describe, it } from '@effect/vitest';
import { DateTime, Duration, Option, pipe } from 'effect';

import { isRateLimited, NO_RATE_LIMITS, updateRateLimits } from '#src/shared/lib/sentry-rate-limits.ts';

/**
 * The time of day each response of these tests arrives at.
 */
const DATE = pipe(DateTime.make('2026-12-01T12:00:00Z'), Option.getOrThrow, DateTime.toUtc);

/**
 * The monotonic clock's reading as each response of these tests arrives, which tells no time of day.
 */
const NOW = Duration.minutes(5);

/**
 * The monotonic clock's reading a number of seconds after the response.
 */
const secondsLater = (seconds: number) => {
  return Duration.sum(NOW, Duration.seconds(seconds));
};

/**
 * The limits after one response with the given status and headers, from none.
 */
const limitsAfter = (status: number, headers: { readonly rateLimits?: string; readonly retryAfter?: string }) => {
  return updateRateLimits(NO_RATE_LIMITS, {
    date: DATE,
    now: NOW,
    rateLimits: Option.fromNullishOr(headers.rateLimits),
    retryAfter: Option.fromNullishOr(headers.retryAfter),
    status,
  });
};

describe('Rate limits', () => {
  it('limits nothing before any response', () => {
    assert.isFalse(isRateLimited(NO_RATE_LIMITS, 'error', NOW));
  });

  it('limits the categories X-Sentry-Rate-Limits names for its seconds, and no others', () => {
    const limits = limitsAfter(200, {
      rateLimits: '60:error;transaction:key, 10:log_item:organization',
    });

    assert.isTrue(isRateLimited(limits, 'error', secondsLater(59)));
    assert.isFalse(isRateLimited(limits, 'error', secondsLater(60)));
    assert.isTrue(isRateLimited(limits, 'transaction', secondsLater(59)));
    assert.isTrue(isRateLimited(limits, 'log_item', secondsLater(9)));
    assert.isFalse(isRateLimited(limits, 'log_item', secondsLater(10)));
  });

  it('limits every category for a limit that names none', () => {
    const limits = limitsAfter(429, {
      rateLimits: '30::organization',
    });

    assert.isTrue(isRateLimited(limits, 'error', secondsLater(29)));
    assert.isTrue(isRateLimited(limits, 'log_item', secondsLater(29)));
  });

  it('ignores categories it does not know', () => {
    const limits = limitsAfter(200, {
      rateLimits: '60:profile:key',
    });

    assert.isFalse(isRateLimited(limits, 'error', NOW));
  });

  it('keeps the longer of two limits on one category', () => {
    const first = limitsAfter(200, {
      rateLimits: '60:error:key',
    });

    const limits = updateRateLimits(first, {
      date: DATE,
      now: NOW,
      rateLimits: Option.some('5:error:key'),
      retryAfter: Option.none(),
      status: 200,
    });

    assert.isTrue(isRateLimited(limits, 'error', secondsLater(59)));
  });

  it('limits every category for the seconds of Retry-After on a 429 without X-Sentry-Rate-Limits', () => {
    const limits = limitsAfter(429, {
      retryAfter: '20',
    });

    assert.isTrue(isRateLimited(limits, 'transaction', secondsLater(19)));
    assert.isFalse(isRateLimited(limits, 'transaction', secondsLater(20)));
  });

  it('limits every category until the HTTP date of Retry-After', () => {
    const limits = limitsAfter(429, {
      retryAfter: 'Tue, 01 Dec 2026 12:00:30 GMT',
    });

    assert.isTrue(isRateLimited(limits, 'error', secondsLater(29)));
    assert.isFalse(isRateLimited(limits, 'error', secondsLater(30)));
  });

  it('limits every category for 60 seconds for a Retry-After it cannot read', () => {
    const limits = limitsAfter(429, {
      retryAfter: 'later',
    });

    assert.isTrue(isRateLimited(limits, 'error', secondsLater(59)));
  });

  it('limits every category for 60 seconds on a 429 without either header', () => {
    const limits = limitsAfter(429, {});

    assert.isTrue(isRateLimited(limits, 'error', secondsLater(59)));
    assert.isFalse(isRateLimited(limits, 'error', secondsLater(60)));
  });

  it('reads a limit without readable seconds as 60 seconds', () => {
    const limits = limitsAfter(200, {
      rateLimits: 'soon:error',
    });

    assert.isTrue(isRateLimited(limits, 'error', secondsLater(59)));
  });

  it('limits nothing after a successful response without limits', () => {
    assert.isFalse(isRateLimited(limitsAfter(200, {}), 'error', NOW));
  });
});
