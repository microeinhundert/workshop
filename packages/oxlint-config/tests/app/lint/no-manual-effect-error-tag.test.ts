import { noManualEffectErrorTag } from '#src/app/lint/no-manual-effect-error-tag.ts';
import { scriptRuleTester } from '#src/shared/lib/rule-tester.ts';

scriptRuleTester.run('house/no-manual-effect-error-tag', noManualEffectErrorTag, {
  invalid: [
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
    {
      code: 'const isTimeout = (error) => Predicate.isTagged(error.reason, "Timeout"); Effect.catchIf(isTimeout, retry);',
      errors: [{ messageId: 'reason' }],
      name: 'reason discrimination in a local predicate passed to catchIf by name',
    },
    {
      code: 'function isTimeout(error) { return Predicate.isTagged(error.reason, "Timeout"); } effect.pipe(Effect.catchFilter(isTimeout, retry));',
      errors: [{ messageId: 'reason' }],
      name: 'reason discrimination in a function declaration passed to catchFilter by name',
    },
    {
      code: 'Effect.catchIf((error) => Predicate.isTagged(error.reason, "Timeout"), retry);',
      errors: [{ messageId: 'reason' }],
      name: 'reason discrimination in an inline predicate',
    },
    {
      code: 'const isMissing = (error) => error._tag === "NotFound"; Effect.catchIf(isMissing, recover);',
      errors: [{ messageId: 'tag' }],
      name: 'a _tag comparison in a local predicate passed to catchIf by name',
    },
  ],
  valid: [
    'const isTimeout = (error) => Predicate.isTagged(error.reason, "Timeout"); isTimeout(value);',
    'Predicate.isTagged(error.reason, "Timeout");',
    'const isTimeout = (error) => Predicate.isTagged(error, "Timeout"); Effect.catchIf(isTimeout, retry);',
    'Effect.catchTag("NotFound", (error) => Effect.gen(function* () { return error._tag === "NotFound"; }));',
    'error._tag === "NotFound";',
    'Effect.catchTag("NotFound", recover);',
    'Effect.catchTag("Wrapper", (error) => error.reason._tag === "Timeout" ? retry : fail);',
  ],
});
