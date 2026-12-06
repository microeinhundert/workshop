import { effectNative } from '@effect/tsgo/oxlint-presets';
import { assert, describe, it } from '@effect/vitest';
import { Array, Struct } from 'effect';

import { PERFORMANCE_KERNEL_RULES } from '#src/app/performance-kernel.ts';
import { HOUSE_PRESET } from '#src/app/preset.ts';

/**
 * The rules a lint run can enable: the preset's own entries and those of Effect's `effect-native` preset, which the
 * effect-tsgo wrapper reports.
 */
const KNOWN_RULES = [...Struct.keys(HOUSE_PRESET.rules ?? {}), ...Struct.keys(effectNative.rules ?? {})];

/**
 * The rules the performance kernel preset names.
 */
const NAMED_RULES = Struct.keys(PERFORMANCE_KERNEL_RULES);

describe('the performance kernel rules', () => {
  it('turn every rule they name off', () => {
    assert.deepStrictEqual(
      Array.dedupe(
        Array.map(NAMED_RULES, (rule) => {
          return PERFORMANCE_KERNEL_RULES[rule];
        }),
      ),
      ['off'],
    );
  });

  it('name only rules a lint run enables', () => {
    assert.deepStrictEqual(Array.difference(NAMED_RULES, KNOWN_RULES), []);
  });

  it('lift the loop, mutation and readonly-type rules, the size limits, the complexity limit and the prefer-effect rules a typed-buffer kernel needs', () => {
    const lifted = [
      'effecttsgo/prefer-effect-array',
      'effecttsgo/prefer-effect-string',
      'eslint/complexity',
      'eslint/max-depth',
      'eslint/max-lines-per-function',
      'eslint/max-params',
      'eslint/max-statements',
      'eslint/no-param-reassign',
      'house/no-loops',
      'house/no-mutation',
      'house/readonly-types',
    ];

    assert.deepStrictEqual(Array.difference(lifted, NAMED_RULES), []);
  });
});
