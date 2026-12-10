import { assert, describe, it } from '@effect/vitest';
import { Array, Option, Record, String } from 'effect';
import type { Rule } from 'vite-plus/lint/plugins';

import { rulePlugin } from '#src/shared/lib/rule-plugin.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * A rule that reports every program.
 */
const reportsProgram: Rule = {
  create: (context) => {
    return {
      Program: (node) => {
        context.report({
          message: 'seen',
          node,
        });
      },
    };
  },
};

/**
 * A rule that throws from `create`.
 */
const crashes: Rule = {
  create: () => {
    Option.getOrThrow(Option.none());

    return {};
  },
};

/**
 * A plugin of three rules: one enabled, one enabled with options and one off with its reason.
 */
const ATLAS = rulePlugin('atlas', {
  crashes: {
    level: 'error',
    rule: crashes,
  },
  'reports-program': {
    level: ['warn', { strict: true }],
    rule: reportsProgram,
  },
  'switched-off': {
    level: 'off',
    note: 'A package enables it where it applies.',
    rule: reportsProgram,
  },
});

/**
 * The guarded rule of the plugin under a name.
 */
const ruleOf = (name: string): Rule => {
  return Option.getOrThrow(Record.get(ATLAS.plugin.rules, name));
};

describe('rulePlugin', () => {
  it('names the plugin by its namespace', () => {
    assert.strictEqual(ATLAS.plugin.meta?.name, 'atlas');
  });

  it('lists the rules of the table by name', () => {
    assert.deepStrictEqual(Array.sort(Record.keys(ATLAS.plugin.rules), String.Order), ['crashes', 'reports-program', 'switched-off']);
  });

  it('configures every rule under its qualified name at its level', () => {
    assert.deepStrictEqual(ATLAS.rules, {
      'atlas/crashes': 'error',
      'atlas/reports-program': ['warn', { strict: true }],
      'atlas/switched-off': 'off',
    });
  });

  it('puts the plugin module and the rules in the configuration fragment', () => {
    assert.deepStrictEqual(ATLAS.config('@scope/atlas/plugin'), {
      jsPlugins: ['@scope/atlas/plugin'],
      rules: ATLAS.rules,
    });
  });
});

ruleTester.run('atlas/reports-program', ruleOf('reports-program'), {
  invalid: [
    {
      code: 'const first = 1;',
      errors: [{ message: 'seen' }],
      name: 'a rule of the plugin runs',
    },
  ],
  valid: [],
});

ruleTester.run('atlas/crashes', ruleOf('crashes'), {
  invalid: [
    {
      code: 'const first = 1;',
      errors: [{ message: /\(the rule atlas\/crashes crashed and reports no more in this run\)$/u }],
      name: 'a crash is reported once under the qualified name',
    },
  ],
  valid: [],
});

ruleTester.run('atlas/crashes, next file', ruleOf('crashes'), {
  invalid: [],
  valid: [
    {
      code: 'const second = 2;',
      name: 'the crashed rule stays quiet on the next file',
    },
  ],
});
