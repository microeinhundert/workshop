import { requireIterationConcurrency } from '#src/app/lint/require-iteration-concurrency.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'missingConcurrency',
};

ruleTester.run('house/require-iteration-concurrency', requireIterationConcurrency, {
  invalid: [
    {
      code: "import { Effect } from 'effect'; const kept = Effect.filter(files, exists);",
      errors: [
        {
          message: '`Effect.filter` runs its effects one after another unless told otherwise, and this call does not say that it means to. Pass `concurrency` in its options: `{ concurrency: 1 }` for one at a time, a number for that many at once.',
        },
      ],
      name: 'the data-first form without options',
      output: "import { Effect } from 'effect'; const kept = Effect.filter(files, exists, {\n  concurrency: 1,\n});",
    },
    {
      code: "import { Effect as Fx } from 'effect'; const kept = files.pipe(Fx.filter((file) => exists(file)));",
      errors: [ERROR],
      name: 'the data-last form without options, under an aliased import',
      output: "import { Effect as Fx } from 'effect'; const kept = files.pipe(Fx.filter((file) => exists(file), {\n  concurrency: 1,\n}));",
    },
    {
      code: "import { Effect } from 'effect'; const read = Effect.partition(files, readFile, { batching: true });",
      errors: [ERROR],
      name: 'options that leave the concurrency out',
    },
    {
      code: "import { Effect } from 'effect'; const checked = Effect.validate(files, check);",
      errors: [ERROR],
      name: 'validate',
      output: "import { Effect } from 'effect'; const checked = Effect.validate(files, check, {\n  concurrency: 1,\n});",
    },
    {
      code: "import { Effect } from 'effect'; const kept = Effect.filterMapEffect(files, toEntry);",
      errors: [ERROR],
      name: 'filterMapEffect',
      output: "import { Effect } from 'effect'; const kept = Effect.filterMapEffect(files, toEntry, {\n  concurrency: 1,\n});",
    },
  ],
  valid: [
    {
      code: "import { Effect } from 'effect'; const kept = Effect.filter(files, exists, { concurrency: 1 });",
      name: 'one at a time, said so',
    },
    {
      code: "import { Effect } from 'effect'; const kept = files.pipe(Effect.filter(exists, { concurrency: 'unbounded' }));",
      name: 'the data-last form with its options',
    },
    {
      code: "import { Effect } from 'effect'; const kept = Effect.filter(files, exists, { ...options });",
      name: 'options that may hold it',
    },
    {
      code: "import { Effect } from 'effect'; const kept = Effect.filter(files, exists, options);",
      name: 'options the rule cannot see into',
    },
    {
      code: "import { Array } from 'effect'; const kept = Array.filter(files, isSource);",
      name: 'a filter that runs no effect',
    },
  ],
});
