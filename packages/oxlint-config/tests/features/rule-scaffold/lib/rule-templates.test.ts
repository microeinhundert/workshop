import { assert, describe, it } from '@effect/vitest';

import { ruleModule, ruleSuite } from '#src/features/rule-scaffold/lib/rule-templates.ts';

describe('the templates of a new rule', () => {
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
