import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import type { FailureClass } from '#src/shared/model/failure-class.ts';
import { gitHubStatusClass } from '#src/shared/model/github-failure-class.ts';

describe('the failure class of a GitHub answer', () => {
  it.each<{
    readonly expected: FailureClass;
    readonly rateLimitRemaining: Option.Option<string>;
    readonly status: number;
  }>([
    {
      expected: 'transient',
      rateLimitRemaining: Option.none(),
      status: 502,
    },
    {
      expected: 'transient',
      rateLimitRemaining: Option.none(),
      status: 429,
    },
    {
      expected: 'transient',
      rateLimitRemaining: Option.some('0'),
      status: 403,
    },
    {
      expected: 'actionable',
      rateLimitRemaining: Option.some('4999'),
      status: 403,
    },
    {
      expected: 'actionable',
      rateLimitRemaining: Option.none(),
      status: 401,
    },
    {
      expected: 'actionable',
      rateLimitRemaining: Option.none(),
      status: 404,
    },
    {
      expected: 'actionable',
      rateLimitRemaining: Option.none(),
      status: 422,
    },
  ])('classes GitHub answering $status as $expected', ({ expected, rateLimitRemaining, status }) => {
    assert.strictEqual(gitHubStatusClass(status, rateLimitRemaining), expected);
  });
});
