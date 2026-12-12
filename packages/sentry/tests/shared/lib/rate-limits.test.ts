import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { isRateLimited, NO_RATE_LIMITS, updateRateLimits } from '#src/shared/lib/rate-limits.ts';

/**
 * When each response of these tests arrives, in milliseconds since the epoch.
 */
const NOW = 1_000_000;

/**
 * The limits after one response with the given status and headers, from none.
 */
const limitsAfter = (status: number, headers: { readonly rateLimits?: string; readonly retryAfter?: string }) => {
  return updateRateLimits(NO_RATE_LIMITS, {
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

    assert.isTrue(isRateLimited(limits, 'error', NOW + 59_000));
    assert.isFalse(isRateLimited(limits, 'error', NOW + 60_000));
    assert.isTrue(isRateLimited(limits, 'transaction', NOW + 59_000));
    assert.isTrue(isRateLimited(limits, 'log_item', NOW + 9000));
    assert.isFalse(isRateLimited(limits, 'log_item', NOW + 10_000));
  });

  it('limits every category for a limit that names none', () => {
    const limits = limitsAfter(429, {
      rateLimits: '30::organization',
    });

    assert.isTrue(isRateLimited(limits, 'error', NOW + 29_000));
    assert.isTrue(isRateLimited(limits, 'log_item', NOW + 29_000));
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
      now: NOW,
      rateLimits: Option.some('5:error:key'),
      retryAfter: Option.none(),
      status: 200,
    });

    assert.isTrue(isRateLimited(limits, 'error', NOW + 59_000));
  });

  it('limits every category for the seconds of Retry-After on a 429 without X-Sentry-Rate-Limits', () => {
    const limits = limitsAfter(429, {
      retryAfter: '20',
    });

    assert.isTrue(isRateLimited(limits, 'transaction', NOW + 19_000));
    assert.isFalse(isRateLimited(limits, 'transaction', NOW + 20_000));
  });

  it('limits every category until the HTTP date of Retry-After', () => {
    const limits = limitsAfter(429, {
      retryAfter: 'Thu, 01 Jan 1970 00:17:10 GMT',
    });

    assert.isTrue(isRateLimited(limits, 'error', NOW + 29_000));
    assert.isFalse(isRateLimited(limits, 'error', NOW + 30_000));
  });

  it('limits every category for 60 seconds for a Retry-After it cannot read', () => {
    const limits = limitsAfter(429, {
      retryAfter: 'later',
    });

    assert.isTrue(isRateLimited(limits, 'error', NOW + 59_000));
  });

  it('limits every category for 60 seconds on a 429 without either header', () => {
    const limits = limitsAfter(429, {});

    assert.isTrue(isRateLimited(limits, 'error', NOW + 59_000));
    assert.isFalse(isRateLimited(limits, 'error', NOW + 60_000));
  });

  it('reads a limit without readable seconds as 60 seconds', () => {
    const limits = limitsAfter(200, {
      rateLimits: 'soon:error',
    });

    assert.isTrue(isRateLimited(limits, 'error', NOW + 59_000));
  });

  it('limits nothing after a successful response without limits', () => {
    assert.isFalse(isRateLimited(limitsAfter(200, {}), 'error', NOW));
  });
});
