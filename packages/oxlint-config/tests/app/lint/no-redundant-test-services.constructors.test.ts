import { noRedundantTestServices } from '#src/app/lint/no-redundant-test-services.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected scope around a test body reports.
 */
const SCOPE_ERROR = {
  messageId: 'redundantTestScope',
};

ruleTester.run('house/no-redundant-test-services', noRedundantTestServices, {
  invalid: [
    {
      code: "import { it } from '@effect/vitest'; it.effect('opens', Effect.fnUntraced(function* () { yield* open; }, Effect.scoped));",
      errors: [SCOPE_ERROR],
      name: 'a scope piped after the generator of Effect.fnUntraced',
    },
    {
      code: "import { it } from '@effect/vitest'; it.effect('opens', Effect.fnUntracedEager(function* () { yield* open; }, Effect.scoped));",
      errors: [SCOPE_ERROR],
      name: 'a scope piped after the generator of Effect.fnUntracedEager',
    },
    {
      code: "import { it } from '@effect/vitest'; it.effect('opens', Effect.fn('opens')(function* () { yield* open; }, Effect.scoped));",
      errors: [SCOPE_ERROR],
      name: 'a scope piped after the generator of a named Effect.fn',
    },
  ],
  valid: ["import { it } from '@effect/vitest'; it.effect('opens', Effect.fnUntracedEager(function* () { yield* open; }, Effect.asVoid));"],
});
