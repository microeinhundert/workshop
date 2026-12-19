import { assert, describe, it } from '@effect/vitest';
import { Array, Option, String } from 'effect';

import { isRuleName, type NewRule, registerRule, registryHasRoom, registryParts, RuleArea, ruleModule, ruleSuite, unindented } from '#src/shared/lib/rule-scaffold.ts';

/**
 * A registry of two rules, in the shape of the area modules of `src/app/lint/registry/`.
 */
const REGISTRY = unindented(`
      import type { RuleTable } from '../../../shared/lib/rule-plugin.ts';
      import { alphaRule } from '../alpha-rule.ts';
      import { omegaRule } from '../omega-rule.ts';

      /**
       * Rules of the test area.
       */
      export const testRules: RuleTable = {
        'alpha-rule': {
          level: 'error',
          rule: alphaRule,
        },
        'omega-rule': {
          level: 'error',
          rule: omegaRule,
        },
      };
  `);

/**
 * A comment, a blank line and the given number of lines of code, which the line limit counts only for the code.
 */
const padding = (lines: number): string => {
  return String.concat('// a comment\n\n', Array.join(Array.replicate('const filler = 0;\n', lines), ''));
};

describe('the rule scaffold', () => {
  it('names the areas of the registry', () => {
    assert.deepStrictEqual(RuleArea.literals, ['effect', 'effect-ban', 'effect-prefer', 'project', 'style', 'tests', 'types', 'ui']);
  });

  it('files the effect-ban area in its api and form parts and every other area in its registry and a part for more', () => {
    assert.deepStrictEqual(registryParts('effect-ban'), ['effect-ban-api', 'effect-ban-form']);

    Array.forEach(
      Array.filter(RuleArea.literals, (literal) => {
        return literal !== 'effect-ban';
      }),
      (area) => {
        assert.deepStrictEqual(registryParts(area), [area, `${area}-more`]);
      },
    );
  });

  it('registers a rule in a part whose table is still empty', () => {
    const registered = registerRule("import type { RuleTable } from '../../../shared/lib/rule-plugin.ts';\n\nexport const testMoreRules: RuleTable = {};\n", {
      level: 'error',
      name: 'beta-rule',
      note: Option.none(),
    });

    assert.strictEqual(
      registered,
      "import type { RuleTable } from '../../../shared/lib/rule-plugin.ts';\nimport { betaRule } from '../beta-rule.ts';\n\nexport const testMoreRules: RuleTable = {\n  'beta-rule': {\n    level: 'error',\n    rule: betaRule,\n  },\n};\n",
    );
  });

  it('counts the lines the lint counts, so a registry has room until its code reaches 250 lines', () => {
    const rule: NewRule = {
      level: 'error',
      name: 'beta-rule',
      note: Option.none(),
    };

    assert.isTrue(registryHasRoom(String.concat(REGISTRY, padding(100)), rule));
    assert.isFalse(registryHasRoom(String.concat(REGISTRY, padding(250)), rule));
  });

  it('accepts a kebab-case rule name and refuses any other', () => {
    assert.isTrue(isRuleName('no-bare-ignore'));
    assert.isTrue(isRuleName('prefer-x2'));
    assert.isFalse(isRuleName('NoBareIgnore'));
    assert.isFalse(isRuleName('house/no-bare-ignore'));
    assert.isFalse(isRuleName('-leading'));
    assert.isFalse(isRuleName(''));
  });

  it('registers a rule between its neighbours, its import among theirs', () => {
    const registered = registerRule(REGISTRY, {
      level: 'error',
      name: 'beta-rule',
      note: Option.none(),
    });

    assert.include(registered, "import { alphaRule } from '../alpha-rule.ts';\nimport { betaRule } from '../beta-rule.ts';\nimport { omegaRule } from '../omega-rule.ts';");
    assert.include(registered, "  'beta-rule': {\n    level: 'error',\n    rule: betaRule,\n  },\n  'omega-rule': {");
  });

  it('registers a rule that sorts last at the end of its table and imports', () => {
    const registered = registerRule(REGISTRY, {
      level: 'error',
      name: 'zeta-rule',
      note: Option.none(),
    });

    assert.include(registered, "import { omegaRule } from '../omega-rule.ts';\nimport { zetaRule } from '../zeta-rule.ts';\n");
    assert.include(registered, "  'zeta-rule': {\n    level: 'error',\n    rule: zetaRule,\n  },\n};\n");
  });

  it('registers a rule that sorts first before the others', () => {
    const registered = registerRule(REGISTRY, {
      level: 'error',
      name: 'abc-rule',
      note: Option.none(),
    });

    assert.include(registered, "import type { RuleTable } from '../../../shared/lib/rule-plugin.ts';\nimport { abcRule } from '../abc-rule.ts';\nimport { alphaRule }");
    assert.include(registered, "= {\n  'abc-rule': {\n    level: 'error',\n    rule: abcRule,\n  },\n  'alpha-rule'");
  });

  it('gives a rule that is off the note that says who enables it', () => {
    const registered = registerRule(REGISTRY, {
      level: 'off',
      name: 'beta-rule',
      note: Option.some('Enabled by the site package.'),
    });

    assert.include(registered, "  'beta-rule': {\n    level: 'off',\n    note: 'Enabled by the site package.',\n    rule: betaRule,\n  },");
  });

  it('escapes an apostrophe and a backslash in the note, so the registry still parses', () => {
    const registered = registerRule(REGISTRY, {
      level: 'off',
      name: 'beta-rule',
      note: Option.some("Enabled by the site's package, not C:\\dir."),
    });

    assert.include(registered, "    note: 'Enabled by the site\\'s package, not C:\\\\dir.',\n");
  });

  it('writes a rule module that exports the rule under its camel-case name', () => {
    const source = ruleModule('beta-rule');

    assert.include(source, 'export const betaRule = defineRule({');
    assert.include(source, "from 'vite-plus/lint/plugins'");
  });

  it('writes a suite named after the rule that fails until the rule reports', () => {
    const source = ruleSuite('beta-rule');

    assert.include(source, "import { betaRule } from '#src/app/lint/beta-rule.ts';");
    assert.include(source, "ruleTester.run('house/beta-rule', betaRule, {");
    assert.include(source, 'errors: [ERROR]');
  });
});
