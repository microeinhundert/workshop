import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Record, Tuple } from 'effect';

import { STUDIO_LINT } from '#src/app/studio-lint.ts';
import { lintProbe, type ProbeConfig, type ProbeModule } from '#tests/helpers/oxlint-probe.ts';

/**
 * A module that imports Effect's `String`, as the playbook does, with a string that holds a backslash and a raw template
 * of the global `String` that spells a hexadecimal escape.
 */
const EFFECT_STRING_MODULE: ProbeModule = {
  file: 'effect-string.ts',
  source: "import { String } from 'effect';\n\nexport const windowsPath = String.toUpperCase('C:\\\\Users');\n\nexport const reset = globalThis.String.raw`\\x1b[0m`;\n",
};

/**
 * The unicorn rules whose fixers rewrite string literals and escapes.
 */
const STRING_FIXER_RULES = ['unicorn/escape-case', 'unicorn/no-hex-escape', 'unicorn/prefer-string-raw'];

/**
 * The preset's entries for the string fixers.
 */
const STRING_FIXER_ENTRIES: ProbeConfig['rules'] = Record.fromEntries(
  Array.map(STRING_FIXER_RULES, (rule) => {
    return Tuple.make(rule, STUDIO_LINT.rules?.[rule]);
  }),
);

/**
 * The unicorn plugin with the preset's categories and the given rule entries.
 */
const unicornConfig = (rules: ProbeConfig['rules']): ProbeConfig => {
  return {
    categories: STUDIO_LINT.categories,
    plugins: ['unicorn'],
    rules,
  };
};

layer(NodeServices.layer)('the string fixers of the preset, run through the Oxlint CLI with --fix', (it) => {
  it.effect('leave a module that imports Effect String as written', () => {
    return Effect.gen(function* () {
      const run = yield* lintProbe(unicornConfig(STRING_FIXER_ENTRIES), [EFFECT_STRING_MODULE], ['--fix']);

      assert.deepStrictEqual(run.sources, [EFFECT_STRING_MODULE.source]);
    });
  });

  it.effect('would rewrite it under the categories alone, so the module exercises the fixers', () => {
    return Effect.gen(function* () {
      const run = yield* lintProbe(unicornConfig({}), [EFFECT_STRING_MODULE], ['--fix']);

      assert.notDeepEqual(run.sources, [EFFECT_STRING_MODULE.source]);
    });
  });
});
