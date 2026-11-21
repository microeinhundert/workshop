import { scriptRuleTester } from '#src/rule-tester.ts';
import { noManualTaggedConstruction } from '#src/rules/no-manual-tagged-construction.ts';

scriptRuleTester.run('no-manual-tagged-construction', noManualTaggedConstruction, {
  invalid: [
    {
      code: 'const value = { _tag: "Ready", payload };',
      errors: [
        {
          messageId: 'manualConstruction',
        },
      ],
    },
    {
      code: 'const value = { ["_tag"]: "Ready" };',
      errors: [
        {
          messageId: 'manualConstruction',
        },
      ],
    },
  ],
  valid: ['Match.when({ _tag: "Ready" }, handleReady);', 'Match.not({ "_tag": "Pending" });', 'Ready.make({ value });', 'new NotFound({ id });', '({ _tag: tag, value });'],
});
