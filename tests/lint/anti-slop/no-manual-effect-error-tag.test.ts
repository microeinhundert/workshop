import { scriptRuleTester } from '#tests/lint/rule-tester.ts';
import { noManualEffectErrorTagRule } from '#tooling/lint/anti-slop/effect/rules/no-manual-effect-error-tag.ts';

scriptRuleTester.run('no-manual-effect-error-tag', noManualEffectErrorTagRule, {
  invalid: [
    {
      code: 'Effect.catch((error) => error._tag === "NotFound" ? recover : fail);',
      errors: [{ messageId: 'tag' }],
    },
    {
      code: 'Effect.catchAll(function (error) { return error.reason._tag === "Timeout" ? retry : fail; });',
      errors: [{ messageId: 'reason' }],
    },
    {
      code: 'Effect.catchIf(predicate, (error) => { switch (error._tag) { case "NotFound": return recover; } });',
      errors: [{ messageId: 'tag' }],
    },
  ],
  valid: ['error._tag === "NotFound";', 'Effect.catchTag("NotFound", recover);', 'Effect.catchTag("Wrapper", (error) => error.reason._tag === "Timeout" ? retry : fail);'],
});
