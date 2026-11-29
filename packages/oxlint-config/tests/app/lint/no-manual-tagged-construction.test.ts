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
    {
      code: 'handle({ reason: { _tag: "Timeout" } });',
      errors: [
        {
          messageId: 'manualConstruction',
        },
      ],
    },
  ],
  valid: [
    'Match.when({ reason: { _tag: "Timeout" } }, f);',
    'Match.whenOr({ cause: { reason: { _tag: "A" } } }, { _tag: "B" }, f);',
    'Match.when([{ _tag: "A" }, { _tag: "B" }], f);',
    'Match.not({ items: [{ _tag: "A" }] }, f);',
    'Match.when({ _tag: "Ready" }, handleReady);',
    'const M = Match; M.when({ _tag: "Ready" }, handleReady);',
    'Match.not({ "_tag": "Pending" });',
    "Match.whenOr({ _tag: 'A' }, { _tag: 'B' }, f);",
    "Match.whenAnd({ _tag: 'A' }, { value: 1 }, f);",
    'Ready.make({ value });',
    'new NotFound({ id });',
    '({ _tag: tag, value });',
  ],
});
