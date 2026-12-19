import { assert, describe, it } from '@effect/vitest';

import { effectBanRules } from '#src/app/lint/registry/effect-ban-rules.ts';

describe('the effect ban rules', () => {
  it('note the one form of a foreign Promise that source accepts, since `Effect.promise` is banned in source', () => {
    const note = effectBanRules['no-expected-promise-defect'].note ?? '';

    assert.notInclude(note, 'in `Effect.promise`');
    assert.include(note, '`Effect.tryPromise({ catch: Cause.die, try })`');
  });
});
