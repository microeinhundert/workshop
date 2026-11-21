import { scriptRuleTester } from '#src/rule-tester.ts';
import { preferEffectMatch } from '#src/rules/prefer-effect-match.ts';

scriptRuleTester.run('prefer-effect-match', preferEffectMatch, {
  invalid: [
    {
      code: 'kind === "a" ? first : kind === "b" ? second : fallback;',
      errors: [
        {
          messageId: 'preferMatch',
        },
      ],
    },
    {
      code: '`a` !== kind ? first : `b` === kind ? second : fallback;',
      errors: [
        {
          messageId: 'preferMatch',
        },
      ],
    },
  ],
  valid: ['kind === "a" ? first : fallback;', 'kind === "a" ? first : other === "b" ? second : fallback;', 'condition ? first : otherCondition ? second : fallback;'],
});
