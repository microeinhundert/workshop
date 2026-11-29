import { noManualTaggedConstruction } from '#src/app/lint/no-manual-tagged-construction.ts';
import { scriptRuleTester } from '#src/shared/lib/rule-tester.ts';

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
  valid: ['Match.when({ _tag: "Ready" }, handleReady);', 'const M = Match; M.when({ _tag: "Ready" }, handleReady);', 'Match.not({ "_tag": "Pending" });', 'Ready.make({ value });', 'new NotFound({ id });', '({ _tag: tag, value });'],
});
