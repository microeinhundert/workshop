import { noThrow } from '#src/app/lint/no-throw.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected `throw` reports.
 */
const ERROR = {
  messageId: 'throw',
};

ruleTester.run('studio/no-throw', noThrow, {
  invalid: [
    {
      code: "const draft = (id: string) => { throw new Error('missing draft ' + id); };",
      errors: [ERROR],
    },
    {
      code: 'const read = Effect.sync(() => { if (missing) { throw new DraftNotFound({ draftId }); } return draft; });',
      errors: [ERROR],
    },
    {
      code: 'const relay = (cause: unknown) => { throw cause; };',
      errors: [ERROR],
    },
  ],
  valid: ['const draft = Effect.fail(new DraftNotFound({ draftId }));', "const unwired = Effect.die('The deletion control renders inside its DeletionFlow.');", 'const checked = Result.fail(DraftInvalid.make({ draftId }));'],
});
