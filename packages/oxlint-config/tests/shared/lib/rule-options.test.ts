import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { ruleOptions } from '#src/shared/lib/rule-options.ts';

/**
 * The options of an example rule: the names it allows, and whether it is strict, each with the default its schema
 * gives.
 */
const ExampleOptions = Schema.Struct({
  allow: Schema.String.pipe(Schema.Array, Schema.withDecodingDefaultKey(Effect.succeed([]))),
  strict: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
});

/**
 * The options the example rule falls back to: every key at its default.
 */
const DEFAULTS: typeof ExampleOptions.Type = {
  allow: [],
  strict: false,
};

describe('ruleOptions', () => {
  const read = ruleOptions(ExampleOptions);

  it('decodes the option object the schema describes', () => {
    const option = {
      allow: ['a'],
      strict: true,
    };

    assert.deepStrictEqual(read(option), option);
  });

  it('fills a key the option leaves out with the default of its schema', () => {
    const option = {
      strict: true,
    };

    assert.deepStrictEqual(read(option), {
      allow: [],
      strict: true,
    });
  });

  it('gives every default when the rule is configured without options', () => {
    assert.deepStrictEqual(read(undefined), DEFAULTS);
  });

  it('gives every default, also for a well-formed key, when one key is not what the schema describes', () => {
    const option = {
      allow: 'a',
      strict: true,
    };

    assert.deepStrictEqual(read(option), DEFAULTS);
  });

  it('fails at module load, naming the key, when a key of the schema has no default', () => {
    const NoDefault = Schema.Struct({
      required: Schema.String,
    });

    assert.throws(() => {
      ruleOptions(NoDefault);
    }, /required/u);
  });
});
