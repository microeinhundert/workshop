import { noManualEffectErrorTag } from '#src/app/lint/no-manual-effect-error-tag.ts';
import { scriptRuleTester } from '#src/shared/lib/rule-tester.ts';

scriptRuleTester.run('no-manual-effect-error-tag', noManualEffectErrorTag, {
  invalid: [
    {
      code: 'const Fx = Effect; Fx.catch((error) => error._tag === "NotFound" ? recover : fail);',
      errors: [
        {
          messageId: 'tag',
        },
      ],
      name: 'a const alias',
    },
    {
      code: 'Effect.catch((error) => error._tag === "NotFound" ? recover : fail);',
      errors: [
        {
          messageId: 'tag',
        },
      ],
    },
    {
      code: 'Effect.catchEager(function (error) { return error.reason._tag === "Timeout" ? retry : fail; });',
      errors: [
        {
          messageId: 'reason',
        },
      ],
    },
    {
      code: 'Effect.catchFilter(filter, (error) => error?._tag === "NotFound" ? recover : fail);',
      errors: [
        {
          messageId: 'tag',
        },
      ],
    },
    {
      code: 'Effect.catch((error) => { switch (error.reason?._tag) { case "Timeout": return retry; } });',
      errors: [
        {
          messageId: 'reason',
        },
      ],
    },
    {
      code: 'Effect.catchIf(predicate, (error) => { switch (error._tag) { case "NotFound": return recover; } });',
      errors: [
        {
          messageId: 'tag',
        },
      ],
    },
    {
      code: 'Effect.catch((error) => Effect.gen(function* () { if (error._tag === "NotFound") { return yield* recover; } return yield* fail; }));',
      errors: [
        {
          messageId: 'tag',
        },
      ],
      name: 'a comparison in a generator the handler returns',
    },
    {
      code: 'Effect.catchIf(predicate, (error) => Effect.sync(() => { switch (error.reason._tag) { case "Timeout": return retry; } }));',
      errors: [
        {
          messageId: 'reason',
        },
      ],
      name: 'a switch in a callback nested inside the handler',
    },
  ],
  valid: [
    'Effect.catchTag("NotFound", (error) => Effect.gen(function* () { return error._tag === "NotFound"; }));',
    'error._tag === "NotFound";',
    'Effect.catchTag("NotFound", recover);',
    'Effect.catchTag("Wrapper", (error) => error.reason._tag === "Timeout" ? retry : fail);',
  ],
});
