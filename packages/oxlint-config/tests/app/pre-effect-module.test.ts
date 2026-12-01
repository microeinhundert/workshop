import { effectNative } from '@effect/tsgo/oxlint-presets';
import { assert, describe, it } from '@effect/vitest';
import { Array, Struct } from 'effect';

import { PRE_EFFECT_MODULE_RULES } from '#src/app/pre-effect-module.ts';
import { STUDIO_LINT } from '#src/app/studio-lint.ts';

/**
 * The rules a lint run can enable: the preset's own entries and those of Effect's `effect-native` preset, which the
 * effect-tsgo wrapper reports.
 */
const KNOWN_RULES = [...Struct.keys(STUDIO_LINT.rules ?? {}), ...Struct.keys(effectNative.rules ?? {})];

/**
 * The rules the pre-Effect module rules name.
 */
const NAMED_RULES = Struct.keys(PRE_EFFECT_MODULE_RULES);

describe('the pre-Effect module rules', () => {
  it('turn every rule they name off', () => {
    const settings = Array.map(NAMED_RULES, (rule) => {
      return PRE_EFFECT_MODULE_RULES[rule];
    });

    assert.deepStrictEqual(Array.dedupe(settings), ['off']);
  });

  it('name only rules a lint run enables', () => {
    assert.deepStrictEqual(Array.difference(NAMED_RULES, KNOWN_RULES), []);
  });

  it('cover the rules harness-kit exempted its pre-Effect modules from one by one', () => {
    const exempted = ['effecttsgo/prefer-effect-array', 'effecttsgo/prefer-effect-string', 'eslint/no-restricted-properties', 'studio/no-mutation', 'studio/no-number-constructor', 'studio/prefer-effect-match', 'studio/prefer-predicate-guard'];

    assert.deepStrictEqual(Array.difference(exempted, NAMED_RULES), []);
  });
});
