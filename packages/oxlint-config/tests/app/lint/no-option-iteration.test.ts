import { noOptionIteration } from '#src/app/lint/no-option-iteration.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'optionIterated',
};

ruleTester.run('house/no-option-iteration', noOptionIteration, {
  invalid: [
    {
      code: "import { Effect, Option } from 'effect'; const sent = Option.fromNullishOr(address).pipe(Effect.forEach(send, { concurrency: 1 }));",
      errors: [
        {
          messageId: 'optionIterated',
        },
      ],
      name: 'the data-last form, piped from an Option',
    },
    {
      code: "import { Array, Effect, pipe } from 'effect'; const sent = pipe(addresses, Array.findFirst(isKnown), Effect.forEach(send));",
      errors: [
        {
          messageId: 'optionIterated',
        },
      ],
      name: 'the data-last form after a step that gives an Option',
    },
    {
      code: "import { Effect, Option } from 'effect'; const sent = Effect.forEach(Option.fromNullishOr(address), send, { concurrency: 1 });",
      errors: [
        {
          message:
            '`Effect.forEach` iterates an `Option` as one element, the `Option` itself, so its function runs once for a `None` too and never gets the value. Run an effect on the value of a `Some` with `Effect.transposeOption(Option.map(option, f))`, or `Option.match` with `Effect.void` for the `None`.',
        },
      ],
      name: 'an Option built in place',
    },
    {
      code: "import { Effect as Fx, Option as O } from 'effect'; const found = O.map(address, normalized); const sent = Fx.forEach(found, send);",
      errors: [ERROR],
      name: 'a const bound to an Option, under aliased imports',
    },
    {
      code: "import { Array, Effect } from 'effect'; const sent = Effect.forEach(Array.head(addresses), send);",
      errors: [ERROR],
      name: 'an Array function that returns an Option',
    },
    {
      code: "import { Effect, Option, pipe } from 'effect'; const found = pipe(address, Option.fromNullishOr, Option.filter(isKnown)); const sent = Effect.forEach(found, send);",
      errors: [ERROR],
      name: 'a pipe that ends in an Option step',
    },
    {
      code: "import { Array, Effect } from 'effect'; const found = addresses.pipe(Array.findFirst(isKnown)); const sent = Effect.forEach(found, send);",
      errors: [ERROR],
      name: 'a pipe that ends in a search of an array',
    },
    {
      code: "import { Effect, type Option } from 'effect'; const notify = (address: Option.Option<string>) => Effect.forEach(address, send);",
      errors: [ERROR],
      name: 'a parameter annotated as an Option',
    },
  ],
  valid: [
    {
      code: "import { Array, Effect, Option } from 'effect'; const sent = Option.fromNullishOr(address).pipe(Option.toArray, Effect.forEach(send)); const all = addresses.pipe(Array.map(normalized), Effect.forEach(send));",
      name: 'a pipe over the list of an Option, or an array',
    },
    {
      code: "import { Effect, Option } from 'effect'; const sent = Effect.forEach(Option.toArray(address), send);",
      name: 'the list of an Option, which holds its value or nothing',
    },
    {
      code: "import { Effect, Option } from 'effect'; const sent = Effect.transposeOption(Option.map(address, send));",
      name: 'the form for the value of an Option',
    },
    {
      code: "import { Array, Effect } from 'effect'; const sent = Effect.forEach(Array.filter(addresses, isKnown), send);",
      name: 'an array',
    },
    {
      code: "import { Effect, Option } from 'effect'; const sent = Effect.forEach(Option.getOrElse(addresses, () => []), send);",
      name: 'the value an Option holds',
    },
    {
      code: "import { Effect } from 'effect'; const notify = (addresses: readonly string[]) => Effect.forEach(addresses, send);",
      name: 'a parameter annotated as an array',
    },
    {
      code: "import { Effect } from 'effect'; const sent = Effect.forEach(send);",
      name: 'the data-last form, whose subject the call does not show',
    },
  ],
});
