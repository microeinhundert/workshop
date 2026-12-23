import { describe } from '@effect/vitest';

import { noStringifiedThrownValue } from '#src/app/lint/no-stringified-thrown-value.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'stringifiedThrownValue',
};

describe('house/no-stringified-thrown-value', () => {
  describe('follows a thrown value into the handler that gets it', () => {
    ruleTester.run('house/no-stringified-thrown-value', noStringifiedThrownValue, {
      invalid: [
        {
          code: 'const read = Effect.tryPromise({ catch: (cause) => new Failed({ message: `cannot read: ${String(cause)}` }), try: load });',
          errors: [
            {
              message:
                '`String` prints `[object Object]` for a thrown object and throws for one without a prototype, which turns the failure this handler makes into a defect. Write `thrownText(cause)` of `@microeinhundert/effect-kit`, which gives an error its name and message, leaves a text as it is and formats any other value, or `Formatter.format(cause)` of `effect` where the module cannot import it.',
            },
          ],
          name: 'the catch of Effect.tryPromise',
        },
        {
          code: "import { Effect, String } from 'effect'; const read = Effect.try({ catch: (cause) => { return String.String(cause); }, try: load });",
          errors: [ERROR],
          name: "the constructor Effect's String module exports, in the catch of Effect.try",
        },
        {
          code: 'const read = Result.try({ catch: (cause) => Failed.make({ message: String(cause) }), try: load });',
          errors: [ERROR],
          name: 'the catch of Result.try',
        },
        {
          code: 'const read = Result.try({ catch(cause) { return String(cause); }, try: load });',
          errors: [ERROR],
          name: 'a catch written as a method',
        },
        {
          code: 'const told = program.pipe(Effect.catchDefect((defect) => Effect.succeed(String(defect))));',
          errors: [ERROR],
          name: 'a handler of defects',
        },
        {
          code: 'const told = Effect.tapDefect(program, (defect) => Effect.sync(() => report(String(defect as Error))));',
          errors: [ERROR],
          name: 'a handler that only looks at the defect, read in an inner function behind an assertion',
        },
        {
          code: 'const told = Stream.catchDefect(lines, (defect) => Stream.succeed(String(defect)));',
          errors: [ERROR],
          name: 'a handler of the defects of a stream',
        },
        {
          code: 'const read = Effect.tryPromise({ catch: String, try: load });',
          errors: [ERROR],
          name: 'the constructor as the catch itself',
        },
        {
          code: "import { Effect, String } from 'effect'; const told = Effect.catchDefect(program, String.String);",
          errors: [ERROR],
          name: 'the constructor as the handler itself',
        },
      ],
      valid: [
        'const read = Effect.tryPromise({ catch: (cause) => new Failed({ message: thrownText(cause) }), try: load });',
        'const read = Effect.tryPromise({ catch: (cause) => new Failed({ message: Formatter.format(cause) }), try: load });',
        {
          code: 'const read = Effect.tryPromise({ catch: (cause) => new Failed({ cause, message: String(count) }), try: load });',
          name: 'another value',
        },
        {
          code: 'const read = Effect.tryPromise({ catch: (cause) => codes.map((cause) => String(cause)), try: load });',
          name: 'a parameter of an inner function that shadows the thrown value',
        },
        {
          code: 'const read = Effect.tryPromise({ catch: ({ code }) => String(code), try: load });',
          name: 'a part taken out of the thrown value',
        },
        {
          code: 'const read = Effect.tryPromise({ catch: toFailure, try: (signal) => load(String(signal)) });',
          name: 'the parameter of another key',
        },
        {
          code: 'const told = Effect.catch(program, (error) => Effect.succeed(String(error)));',
          name: 'a typed failure',
        },
        {
          code: "import { Effect } from 'other'; const read = Effect.tryPromise({ catch: (cause) => String(cause), try: load });",
          name: 'a function of another package',
        },
        {
          code: "import { String } from 'other'; const read = Effect.tryPromise({ catch: (cause) => String(cause), try: load });",
          name: 'a function of another package that has the name of the constructor',
        },
        'const read = client.run({ catch: (cause) => String(cause), try: load });',
        'const names = Array.map(keys, String);',
      ],
    });
  });
});
