import { assert, describe, it } from '@effect/vitest';
import { Schema } from 'effect';

import { ruleOptions } from '#src/shared/lib/rule-options.ts';

/**
 * The options of an example rule: the names it allows, and whether it is strict.
 */
const ExampleOptions = Schema.Struct({
  allow: Schema.String.pipe(Schema.Array, Schema.optionalKey),
  strict: Schema.optionalKey(Schema.Boolean),
});

/**
 * The options the example rule falls back to.
 */
const DEFAULTS: typeof ExampleOptions.Type = {
  allow: [],
  strict: false,
};

describe('ruleOptions', () => {
  const read = ruleOptions(ExampleOptions, DEFAULTS);

  it('decodes the option object the schema describes', () => {
    const option = {
      allow: ['a'],
      strict: true,
    };

    assert.deepStrictEqual(read(option), option);
  });

  it('keeps an absent key absent, so the rule applies its own default for it', () => {
    const option = {
      strict: true,
    };

    assert.deepStrictEqual(read(option), option);
  });

  it('gives the defaults when the rule is configured without options', () => {
    assert.deepStrictEqual(read(undefined), DEFAULTS);
  });

  it('gives the defaults when the option is not what the schema describes', () => {
    const option = {
      allow: 'a',
    };

    assert.deepStrictEqual(read(option), DEFAULTS);
  });
});
