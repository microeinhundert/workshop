import { assert, describe, it } from '@effect/vitest';
import { ruleTester } from '@microeinhundert/oxlint-config/rule-tester';
import { Array, Function, Option, Order, Record } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { architectureRulePlugin } from '#src/app/plugin.ts';
import type { Architecture } from '#src/shared/model/architecture.ts';
import { LAYERED_ARCHITECTURE, type LayeredRole } from '#tests/helpers/layered-architecture.ts';

/**
 * An architecture whose layers cannot be read, so the rule crashes on every file it checks.
 */
const UNREADABLE_ARCHITECTURE: Architecture<LayeredRole> = {
  ...LAYERED_ARCHITECTURE,
  get layers(): readonly string[] {
    throw new Error('the layers cannot be read');
  },
};

/**
 * The plugin of a package whose architecture cannot be read.
 */
const crashing = architectureRulePlugin('atlas', UNREADABLE_ARCHITECTURE).plugin;

/**
 * The rule of a crashing plugin.
 */
const crashingRule = Option.getOrThrow(Record.get(crashing.rules, 'hexagonal-architecture'));

/**
 * A rule a package adds to its architecture plugin.
 */
const quietRule = defineRule({
  create: Function.constant({}),
  meta: {
    type: 'problem',
  },
});

describe('architectureRulePlugin', () => {
  it('names the plugin by the package and holds the one rule', () => {
    const { plugin } = architectureRulePlugin('atlas', LAYERED_ARCHITECTURE);

    assert.strictEqual(plugin.meta?.name, 'atlas');
    assert.deepStrictEqual(Record.keys(plugin.rules), ['hexagonal-architecture']);
  });

  it('gives the configuration that loads the plugin module and enables the rule as an error', () => {
    const parts = architectureRulePlugin('atlas', LAYERED_ARCHITECTURE);

    assert.deepStrictEqual(parts.config('./tooling/lint/atlas-plugin.ts'), {
      jsPlugins: ['./tooling/lint/atlas-plugin.ts'],
      rules: {
        'atlas/hexagonal-architecture': 'error',
      },
    });
    assert.strictEqual(parts.plugin.meta?.name, 'atlas');
  });

  it('holds the rules a package adds beside the architecture rule, under the same name', () => {
    const parts = architectureRulePlugin('atlas', LAYERED_ARCHITECTURE, {
      'keep-quiet': {
        level: 'off',
        note: 'The package enables it where it applies.',
        rule: quietRule,
      },
    });

    assert.deepStrictEqual(Array.sort(Record.keys(parts.plugin.rules), Order.String), ['hexagonal-architecture', 'keep-quiet']);
    assert.deepStrictEqual(parts.config('./tooling/lint/atlas-plugin.ts').rules, {
      'atlas/hexagonal-architecture': 'error',
      'atlas/keep-quiet': 'off',
    });
  });
});

ruleTester.run('atlas/hexagonal-architecture crash', crashingRule, {
  invalid: [
    {
      code: "import { saveDraft } from '#src/features/drafts/lib/save-draft.ts';",
      errors: [{ message: /^the layers cannot be read .*\(the rule atlas\/hexagonal-architecture crashed and reports no more in this run\)$/u }],
      name: 'the first crash is reported once under the rule name',
    },
  ],
  valid: [],
});

ruleTester.run('atlas/hexagonal-architecture crash, next file', crashingRule, {
  invalid: [],
  valid: [
    {
      code: "import { saveDraft } from '#src/features/drafts/lib/save-draft.ts';",
      name: 'a crashed rule stays quiet on the next file',
    },
  ],
});
