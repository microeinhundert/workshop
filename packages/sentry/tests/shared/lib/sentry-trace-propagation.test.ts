import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { isPropagationTarget } from '#src/shared/lib/sentry-trace-propagation.ts';

describe('isPropagationTarget', () => {
  it('takes every URL without targets', () => {
    assert.isTrue(isPropagationTarget('https://payments.example/charge', Option.none()));
  });

  it('takes a URL that holds a target string or matches a target pattern', () => {
    const targets = Option.some(['api.example', /^https:\/\/payments\./u]);

    assert.isTrue(isPropagationTarget('https://api.example/orders', targets));
    assert.isTrue(isPropagationTarget('https://payments.example/charge', targets));
    assert.isFalse(isPropagationTarget('https://cdn.example/logo.svg', targets));
  });
});
