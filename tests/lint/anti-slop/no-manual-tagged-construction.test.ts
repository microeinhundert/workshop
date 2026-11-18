import { scriptRuleTester } from '#tests/lint/rule-tester.ts';
import { noManualTaggedConstructionRule } from '#tooling/lint/anti-slop/effect/rules/no-manual-tagged-construction.ts';

scriptRuleTester.run('no-manual-tagged-construction', noManualTaggedConstructionRule, {
  invalid: [
    {
      code: 'const value = { _tag: "Ready", payload };',
      errors: [{ messageId: 'manualConstruction' }],
    },
    {
      code: 'const value = { ["_tag"]: "Ready" };',
      errors: [{ messageId: 'manualConstruction' }],
    },
  ],
  valid: ['Match.when({ _tag: "Ready" }, handleReady);', 'Match.not({ "_tag": "Pending" });', 'Ready.make({ value });', 'new NotFound({ id });', '({ _tag: tag, value });'],
});
