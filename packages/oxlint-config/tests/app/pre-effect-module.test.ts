import { effectNative } from '@effect/tsgo/oxlint-presets';
import { assert, describe, it } from '@effect/vitest';
import { Array, Struct } from 'effect';

import { HOUSE_LINT } from '#src/app/house-lint.ts';
import { PRE_EFFECT_MODULE_RULES } from '#src/app/pre-effect-module.ts';

/**
 * The rules a lint run can enable: the preset's own entries and those of Effect's `effect-native` preset, which the
 * effect-tsgo wrapper reports.
 */
const KNOWN_RULES = [...Struct.keys(HOUSE_LINT.rules ?? {}), ...Struct.keys(effectNative.rules ?? {})];

/**
 * The rules the pre-Effect module rules name.
 */
const NAMED_RULES = Struct.keys(PRE_EFFECT_MODULE_RULES);

describe('the pre-Effect module rules', () => {
  it('turn every rule they name off but the accumulating-spread check, which they turn on', () => {
    const settings = Array.map(Array.difference(NAMED_RULES, ['oxc/no-accumulating-spread']), (rule) => {
      return PRE_EFFECT_MODULE_RULES[rule];
    });

    assert.deepStrictEqual(Array.dedupe(settings), ['off']);
    assert.strictEqual(PRE_EFFECT_MODULE_RULES['oxc/no-accumulating-spread'], 'error');
  });

  it('name only rules a lint run enables', () => {
    assert.deepStrictEqual(Array.difference(NAMED_RULES, KNOWN_RULES), []);
  });

  it('cover the rules a bin that runs before Effect loads exempted from one by one', () => {
    const exempted = ['effecttsgo/prefer-effect-array', 'effecttsgo/prefer-effect-string', 'eslint/no-restricted-properties', 'house/no-mutation', 'house/no-number-constructor', 'house/prefer-effect-match', 'house/prefer-predicate-guard'];

    assert.deepStrictEqual(Array.difference(exempted, NAMED_RULES), []);
  });
});
