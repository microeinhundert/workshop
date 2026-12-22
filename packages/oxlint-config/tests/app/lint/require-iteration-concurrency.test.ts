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

// The suite compares each fix's `output` as text, and nothing type-checks it (#2531): every one below was compiled once
// by hand, with its free names declared, against the installed Effect. An output that is added or changed is compiled
// the same way before it is written here.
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
      errors: [ERROR],
      name: 'a predicate that asks the file system',
      output: `${IMPORT}const kept = Effect.filter(files, (file) => fileSystem.exists(file), {\n  concurrency: 1,\n});`,
    },
    {
      code: "import { Effect as Fx, pipe } from 'effect'; const kept = pipe(files, Fx.filter((file) => Fx.succeed(isSource(file))));",
      errors: [ERROR],
      name: 'the data-last form of a predicate that returns an effect, under an aliased import',
      output: "import { Effect as Fx, pipe } from 'effect'; const kept = pipe(files, Fx.filter((file) => Fx.succeed(isSource(file)), {\n  concurrency: 1,\n}));",
    },
    {
      code: `${IMPORT}const kept = Effect.filter(files, (file) => stat(file).pipe(Effect.map(isFile)));`,
      errors: [ERROR],
      name: 'a predicate that pipes into an effect',
      output: `${IMPORT}const kept = Effect.filter(files, (file) => stat(file).pipe(Effect.map(isFile)), {\n  concurrency: 1,\n});`,
    },
    {
      code: `${IMPORT}const kept = Effect.filter(files, Effect.fnUntraced(function* (file: string) { return yield* exists(file); }));`,
      errors: [ERROR],
      name: 'an effectful function as the predicate',
      output: `${IMPORT}const kept = Effect.filter(files, Effect.fnUntraced(function* (file: string) { return yield* exists(file); }), {\n  concurrency: 1,\n});`,
    },
    {
      code: `${IMPORT}const isGone = Effect.fn('isGone')(function* (file: string) { return yield* exists(file); }); const kept = Effect.filter(files, isGone);`,
      errors: [ERROR],
      name: 'an effectful function of the file, by its name',
      output: `${IMPORT}const isGone = Effect.fn('isGone')(function* (file: string) { return yield* exists(file); }); const kept = Effect.filter(files, isGone, {\n  concurrency: 1,\n});`,
    },
    {
      code: `${IMPORT}const isGone = (file: string) => Effect.map(exists(file), Boolean); const kept = Effect.filter(files, (file) => isGone(file));`,
      errors: [ERROR],
      name: 'a predicate that calls an effectful function of the file',
      output: `${IMPORT}const isGone = (file: string) => Effect.map(exists(file), Boolean); const kept = Effect.filter(files, (file) => isGone(file), {\n  concurrency: 1,\n});`,
    },
    {
      code: `${IMPORT}const settled = Effect.filter(runs, Effect.isSuccess);`,
      errors: [ERROR],
      name: 'a question of Effect that runs the effect it asks about',
      output: `${IMPORT}const settled = Effect.filter(runs, Effect.isSuccess, {\n  concurrency: 1,\n});`,
    },
    {
      code: `${IMPORT}const read = Effect.partition(files, readFile, { batching: true });`,
      errors: [ERROR],
      name: 'options that leave the concurrency out',
    },
    {
      code: `${IMPORT}const OPTIONS = { discard: true }; const read = Effect.replicateEffect(emit, 3, OPTIONS);`,
      errors: [ERROR],
      name: 'options held by a constant that leave the concurrency out',
    },
    {
      code: "import { Effect, pipe } from 'effect'; const checked = pipe(files, Effect.validate(check));",
      errors: [ERROR],
      name: 'the one argument of the data-last form',
      output: "import { Effect, pipe } from 'effect'; const checked = pipe(files, Effect.validate(check, {\n  concurrency: 1,\n}));",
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
      code: `${IMPORT}const readAll = (files: readonly string[]) => Effect.partition(files, readFile);`,
      errors: [ERROR],
      name: 'a named function after a list the file shows',
      output: `${IMPORT}const readAll = (files: readonly string[]) => Effect.partition(files, readFile, {\n  concurrency: 1,\n});`,
    },
    {
      code: `${IMPORT}const program = Effect.gen(function* () { return yield* Effect.partition(files, readFile); });`,
      errors: [ERROR],
      name: 'two names in a call that is run, which are the elements and the function',
      output: `${IMPORT}const program = Effect.gen(function* () { return yield* Effect.partition(files, readFile, {\n  concurrency: 1,\n}); });`,
    },
    {
      code: `${IMPORT}const read = Effect.partition(files, readFile).pipe(Effect.map(countOf));`,
      errors: [ERROR],
      name: 'two names in a call that is piped, which are the elements and the function',
      output: `${IMPORT}const read = Effect.partition(files, readFile, {\n  concurrency: 1,\n}).pipe(Effect.map(countOf));`,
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
      code: `${IMPORT}const ROUNDS = 3; const runs = Effect.replicateEffect(emit, ROUNDS);`,
      errors: [ERROR],
      name: 'a replication of a count the file names',
      output: `${IMPORT}const ROUNDS = 3; const runs = Effect.replicateEffect(emit, ROUNDS, {\n  concurrency: 1,\n});`,
    },
    {
      code: `${IMPORT}const runs = Effect.replicateEffect(Effect.andThen(fix, format), rounds);`,
      errors: [ERROR],
      name: 'a replication of an effect written out',
      output: `${IMPORT}const runs = Effect.replicateEffect(Effect.andThen(fix, format), rounds, {\n  concurrency: 1,\n});`,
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
      code: `import { Array, Effect, Predicate, String } from 'effect'; const kept = [Effect.filter(values, Predicate.isString), Effect.filter(values, String.isNonEmpty), Effect.filter(values, Array.contains('a'))];`,
      name: 'a predicate of a pure module of effect, passed by reference',
    },
    {
      code: `${IMPORT}const kept = [Effect.filter(values, Effect.isEffect), Effect.filter(values, (value) => Effect.isEffect(value))];`,
      name: 'the guard of Effect, which runs no effect',
    },
    {
      code: `${IMPORT}const kept = [Effect.filter(files, (file) => Effect.runSync(exists(file))), Effect.filter(files, (file) => exists(file).pipe(Effect.runSync))];`,
      name: 'a predicate that runs its effect itself and returns what it gives',
    },
    {
      code: `${IMPORT}const isShown = (file: File) => !file.hidden; const kept = [Effect.filter(files, isShown), Effect.filter(files, (file) => isShown(file))];`,
      name: 'a plain predicate of the file, by its name',
    },
    {
      code: `${IMPORT}const kept = [Effect.filter(files, (file) => allowed.includes(file)), Effect.filter(files, (file) => seen.has(file)), Effect.filter(files, (file) => SOURCE.test(file)), Effect.filter(files, (file) => Boolean(file)), Effect.filter(files, (file) => file.hidden)];`,
      name: 'a predicate that asks a plain value',
    },
    {
      code: `${IMPORT}const kept = files.pipe(Effect.filter(exists, options));`,
      name: 'the data-last form with options the rule cannot see into',
    },
    {
      code: `${IMPORT}const kept = files.pipe(Effect.flatMap(Effect.filter((file) => exists(file).pipe(Effect.map(isOpen)), options)));`,
      name: 'the data-last form handed to another function, its options a name',
    },
    {
      code: `import { Array, Effect } from 'effect'; const read = Array.map(lists, Effect.partition(readFile, options));`,
      name: 'the data-last form handed to a function that maps, its options a name',
    },
    {
      code: `${IMPORT}const readFile = Effect.fn('readFile')(function* (file: string) { return yield* load(file); }); const readAll = Effect.partition(readFile, options);`,
      name: 'the data-last form of an effectful function of the file, its options a name',
    },
    {
      code: `${IMPORT}const OPTIONS = { concurrency: 4 }; const read = [Effect.partition(files, readFile, OPTIONS), lists.map(Effect.partition(readFile, OPTIONS))];`,
      name: 'options held by a constant that say it',
    },
    {
      code: `${IMPORT}const read = [Effect.partition(...args), Effect.partition(files, ...rest)];`,
      name: 'arguments that are spread, which may hold the options',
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
    {
      code: `import { isOpen } from './files.ts'; ${IMPORT}const kept = [Effect.filter(files, isOpen), Effect.filter(files, (file) => isOpen(file)), Effect.filter(files, (file) => store.isOpen(file))];`,
      name: 'a gap on purpose: a predicate the file does not show, which may be plain',
    },
    {
      code: `import { readFile } from './files.ts'; ${IMPORT}const readAll = (files) => Effect.partition(files, readFile);`,
      name: 'a gap on purpose: two names the file does not show, which may be the function and its options',
    },
    {
      code: `${IMPORT}const runs = Effect.replicateEffect(emit, rounds);`,
      name: 'a gap on purpose: a replication of two names, which may be the count and its options',
    },
    {
      code: `${IMPORT}const partition = Effect.partition; const read = partition(files, (file) => readFile(file));`,
      name: 'a gap on purpose: an alias of the function, which house/no-rename-alias reports itself',
    },
    {
      code: `${IMPORT}const { partition } = Effect; const read = partition(files, (file) => readFile(file));`,
      name: 'a gap on purpose: a destructured function, as every rule that resolves names leaves it',
    },
  ],
});
