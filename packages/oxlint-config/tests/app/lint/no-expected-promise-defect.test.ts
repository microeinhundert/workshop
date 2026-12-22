import { noExpectedPromiseDefect } from '#src/app/lint/no-expected-promise-defect.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each read failure of an `Effect.promise` reports.
 */
const ERROR = {
  messageId: 'promiseDefect',
};

ruleTester.run('house/no-expected-promise-defect', noExpectedPromiseDefect, {
  invalid: [
    {
      code: "import { Effect } from 'effect'; const answer = Effect.exit(Effect.promise(() => { return handler(request); }));",
      errors: [ERROR],
    },
    {
      code: "import { Effect } from 'effect'; const answer = Effect.flip(Effect.promise(() => { return handler(request); }));",
      errors: [ERROR],
    },
    {
      code: "import { Effect } from 'effect'; const answer = Effect.result(Effect.promise(() => { return handler(request); }));",
      errors: [ERROR],
    },
    {
      code: "import { Effect } from 'effect'; const answer = Effect.promise(() => { return handler(request); }).pipe(Effect.exit);",
      errors: [ERROR],
    },
    {
      code: "import { Effect, pipe } from 'effect'; const answer = pipe(Effect.promise(() => { return handler(request); }), Effect.exit);",
      errors: [ERROR],
    },
    {
      code: "import { exit, promise } from 'effect/Effect'; const answer = exit(promise(() => { return handler(request); }));",
      errors: [ERROR],
    },
  ],
  valid: [
    "import { Effect } from 'effect'; const rejection = Effect.flip(Effect.tryPromise({ catch: String, try: () => { return handler(request); } }));",
    "import { Effect } from 'effect'; const answer = Effect.exit(Effect.fail('missing'));",
    "import { Effect } from 'effect'; const response = Effect.promise(() => { return handler(request); }).pipe(Effect.map(read));",
    "import { Effect } from 'effect'; const response = Effect.promise(() => { return handler(request); });",
    "import { Effect } from 'other'; const answer = Effect.exit(Effect.promise(read));",
  ],
});
