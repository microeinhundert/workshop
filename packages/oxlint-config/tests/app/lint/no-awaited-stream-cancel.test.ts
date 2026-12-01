import { noAwaitedStreamCancel } from '#src/app/lint/no-awaited-stream-cancel.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'awaitedCancel',
};

ruleTester.run('studio/no-awaited-stream-cancel', noAwaitedStreamCancel, {
  invalid: [
    {
      code: "import { Effect } from 'effect'; const release = Effect.tryPromise({ catch: fail, try: () => { return body.cancel(); } });",
      errors: [ERROR],
      name: 'a cancel returned from a block-bodied try',
    },
    {
      code: "import { Effect } from 'effect'; const release = Effect.tryPromise({ catch: fail, try: () => body.cancel() });",
      errors: [ERROR],
      name: 'a cancel that is the expression body of try',
    },
    {
      code: "import { Effect } from 'effect'; const release = Effect.tryPromise({ catch: fail, try: async () => { await body.cancel(); } });",
      errors: [ERROR],
      name: 'an awaited cancel',
    },
    {
      code: "import { Effect } from 'effect'; const release = Effect.tryPromise(() => reader.cancel());",
      errors: [ERROR],
      name: 'a cancel in the function form of tryPromise',
    },
  ],
  valid: [
    "import { Effect } from 'effect'; const read = Effect.tryPromise({ catch: fail, try: () => body.text() });",
    'const release = tryPromise({ catch: fail, try: () => body.cancel() });',
    "import { Effect } from 'effect'; const stop = () => { return animation.cancel(); };",
    "import { Effect } from 'effect'; const release = Effect.tryPromise({ catch: fail, try: () => { void body.cancel(); return Promise.resolve(); } });",
    "import { Effect } from 'effect'; const release = Effect.tryPromise({ catch: fail, try: () => body.cancel('reason') });",
  ],
});
