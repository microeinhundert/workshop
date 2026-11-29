import { noManualTagComparison } from '#src/app/lint/no-manual-tag-comparison.ts';
import { scriptRuleTester } from '#src/shared/lib/rule-tester.ts';

scriptRuleTester.run('no-manual-tag-comparison', noManualTagComparison, {
  invalid: [
    {
      code: 'value._tag === "Ready";',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: '"Ready" !== value["_tag"];',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: 'value?._tag === "Ready";',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: '"Ready" === (value._tag);',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: 'switch (value._tag) { case "Ready": handleReady(value); }',
      errors: [
        {
          messageId: 'manualSwitch',
        },
      ],
    },
    {
      code: 'switch (value?._tag) { case "Ready": handleReady(value); }',
      errors: [
        {
          messageId: 'manualSwitch',
        },
      ],
    },
  ],
  valid: [
    'Predicate.isTagged("Ready")(value);',
    'Match.value(value).pipe(Match.tag("Ready", handleReady));',
    'if (value.status === "Ready") handleReady(value);',
    'Effect.catch((error) => error._tag === "NotFound" ? recover : fail);',
    'const { catch: recoverAll } = Effect; recoverAll((error) => error._tag === "NotFound" ? recover : fail);',
  ],
});
