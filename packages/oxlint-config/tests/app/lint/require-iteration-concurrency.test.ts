import { requireIterationConcurrency } from '#src/app/lint/require-iteration-concurrency.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic a call reports that says no concurrency.
 */
const ERROR = {
  messageId: 'missingConcurrency',
};

/**
 * The import every case resolves `Effect` through.
 */
const IMPORT = "import { Effect } from 'effect'; ";

ruleTester.run('house/require-iteration-concurrency', requireIterationConcurrency, {
  invalid: [
    {
      code: `${IMPORT}const read = Effect.partition(files, (file) => readFile(file));`,
      errors: [
        {
          message: '`Effect.partition` runs its effects one after another unless told otherwise, and this call does not say that it means to. Pass `concurrency` in its options: `{ concurrency: 1 }` for one at a time, a number for that many at once.',
        },
      ],
      name: 'the data-first form without options',
      output: `${IMPORT}const read = Effect.partition(files, (file) => readFile(file), {\n  concurrency: 1,\n});`,
    },
    {
      code: `${IMPORT}const kept = Effect.filter(files, (file) => fileSystem.exists(file));`,
      errors: [
        {
          message:
            '`Effect.filter` runs an effectful predicate on one element after another unless told otherwise, and this call does not say that it means to. Pass `concurrency` in its options: `{ concurrency: 1 }` for one at a time, a number for that many at once. A predicate that returns a plain boolean runs no effect and takes no options: filter with `Array.filter`.',
        },
      ],
      name: 'a predicate whose call may be an effect or not, which gets no fix',
    },
    {
      code: "import { Effect as Fx } from 'effect'; const kept = files.pipe(Fx.filter((file) => Fx.succeed(isSource(file))));",
      errors: [
        {
          messageId: 'missingFilterConcurrency',
        },
      ],
      name: 'the data-last form of a predicate that returns an effect, under an aliased import',
      output: "import { Effect as Fx } from 'effect'; const kept = files.pipe(Fx.filter((file) => Fx.succeed(isSource(file)), {\n  concurrency: 1,\n}));",
    },
    {
      code: `${IMPORT}const kept = Effect.filter(files, (file) => stat(file).pipe(Effect.map(isFile)));`,
      errors: [
        {
          messageId: 'missingFilterConcurrency',
        },
      ],
      name: 'a predicate that pipes into an effect',
      output: `${IMPORT}const kept = Effect.filter(files, (file) => stat(file).pipe(Effect.map(isFile)), {\n  concurrency: 1,\n});`,
    },
    {
      code: `${IMPORT}const kept = Effect.filter(files, Effect.fnUntraced(function* (file) { return yield* exists(file); }));`,
      errors: [
        {
          messageId: 'missingFilterConcurrency',
        },
      ],
      name: 'an effectful function as the predicate',
      output: `${IMPORT}const kept = Effect.filter(files, Effect.fnUntraced(function* (file) { return yield* exists(file); }), {\n  concurrency: 1,\n});`,
    },
    {
      code: `${IMPORT}const kept = Effect.filter(files, exists);`,
      errors: [
        {
          messageId: 'missingFilterConcurrency',
        },
      ],
      name: 'a named last argument, which may be the predicate or the options of the data-last form',
    },
    {
      code: `${IMPORT}const check = Effect.validate(rule, this.options);`,
      errors: [ERROR],
      name: 'a member as the last argument, which may be the options',
    },
    {
      code: `${IMPORT}const read = Effect.partition(files, readFile, { batching: true });`,
      errors: [ERROR],
      name: 'options that leave the concurrency out',
    },
    {
      code: `${IMPORT}const checked = files.pipe(Effect.validate(check));`,
      errors: [ERROR],
      name: 'the one argument of the data-last form',
      output: `${IMPORT}const checked = files.pipe(Effect.validate(check, {\n  concurrency: 1,\n}));`,
    },
    {
      code: `${IMPORT}const kept = Effect.filterMapEffect(files, (file) => toEntry(file));`,
      errors: [
        {
          message:
            '`Effect.filterMapEffect` runs its effects one after another unless told otherwise, and this call does not say that it means to. Pass `concurrency` in its options: `{ concurrency: 1 }` for one at a time. With more at once it collects the results in the order they complete, not in that of the elements.',
        },
      ],
      name: 'filterMapEffect, whose order a concurrency changes',
      output: `${IMPORT}const kept = Effect.filterMapEffect(files, (file) => toEntry(file), {\n  concurrency: 1,\n});`,
    },
    {
      code: `${IMPORT}const runs = Effect.replicateEffect(emit, ROUNDS, { discard: true });`,
      errors: [ERROR],
      name: 'a replication whose options leave the concurrency out',
    },
    {
      code: `${IMPORT}const runs = Effect.replicateEffect(emit, 3);`,
      errors: [ERROR],
      name: 'a replication of a written count',
      output: `${IMPORT}const runs = Effect.replicateEffect(emit, 3, {\n  concurrency: 1,\n});`,
    },
    {
      code: `${IMPORT}const runs = Effect.replicateEffect(emit, ROUNDS);`,
      errors: [ERROR],
      name: 'a replication of a named count, which may be the options',
    },
    {
      code: `${IMPORT}const runs = Effect.replicateEffect(3)(emit);`,
      errors: [ERROR],
      name: 'the curried replication',
      output: `${IMPORT}const runs = Effect.replicateEffect(3, {\n  concurrency: 1,\n})(emit);`,
    },
  ],
  valid: [
    {
      code: `${IMPORT}const evens = Effect.filter([1, 2, 3, 4], (n) => n % 2 === 0);`,
      name: 'a predicate that compares, which runs no effect',
    },
    {
      code: `${IMPORT}const kept = Effect.filter(files, (file) => { if (file === own) { return false; } return !file.hidden && file.size > 0; });`,
      name: 'a predicate of plain booleans on every path',
    },
    {
      code: `import { Effect, String } from 'effect'; const kept = Effect.filter(files, (file) => String.isNonEmpty(file));`,
      name: 'a predicate that asks a pure module of effect',
    },
    {
      code: `${IMPORT}const kept = files.pipe(Effect.filter(exists, options));`,
      name: 'the data-last form with options the rule cannot see into',
    },
    {
      code: `${IMPORT}const kept = Effect.filter(files, exists, { concurrency: 1 });`,
      name: 'one at a time, said so',
    },
    {
      code: `${IMPORT}const kept = files.pipe(Effect.filter(exists, { concurrency: 'unbounded' }));`,
      name: 'the data-last form with its options',
    },
    {
      code: `${IMPORT}const kept = Effect.filter(files, exists, { ...options });`,
      name: 'options that may hold it',
    },
    {
      code: `${IMPORT}const kept = Effect.filter(files, exists, options);`,
      name: 'options the rule cannot see into',
    },
    {
      code: `${IMPORT}const runs = emit.pipe(Effect.replicateEffect(ROUNDS, options));`,
      name: 'a piped replication with options the rule cannot see into',
    },
    {
      code: `${IMPORT}const runs = Effect.replicateEffect(emit, 3, { concurrency: 'unbounded' });`,
      name: 'a replication that says its concurrency',
    },
    {
      code: "import { Array } from 'effect'; const kept = Array.filter(files, isSource);",
      name: 'a filter that runs no effect',
    },
  ],
});
