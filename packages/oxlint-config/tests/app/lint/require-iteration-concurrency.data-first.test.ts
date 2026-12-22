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

// What tells a call of two arguments whose options are missing from one that takes its options second. Every output
// below was compiled once by hand, as those of the main suite.
ruleTester.run('house/require-iteration-concurrency', requireIterationConcurrency, {
  invalid: [
    {
      code: `${IMPORT}const readAll = (files: readonly string[]) => Effect.partition(files, readFile);`,
      errors: [ERROR],
      name: 'a named function after a list the file shows',
      output: `${IMPORT}const readAll = (files: readonly string[]) => Effect.partition(files, readFile, {\n  concurrency: 1,\n});`,
    },
    {
      code: `${IMPORT}const read = Effect.partition(files as readonly string[], readFile);`,
      errors: [ERROR],
      name: 'a named function after a list an assertion types',
      output: `${IMPORT}const read = Effect.partition(files as readonly string[], readFile, {\n  concurrency: 1,\n});`,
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
      code: "import { Effect, pipe } from 'effect'; const read = pipe(Effect.partition(files, readFile), Effect.map(countOf));",
      errors: [ERROR],
      name: 'two names in a call that pipe hands to a function of Effect',
      output: "import { Effect, pipe } from 'effect'; const read = pipe(Effect.partition(files, readFile, {\n  concurrency: 1,\n}), Effect.map(countOf));",
    },
    {
      code: "import { Effect, pipe } from 'effect'; const answer = pipe(Effect.partition(files, readFile), Effect.runPromise);",
      errors: [ERROR],
      name: 'two names in a call that pipe hands to a run',
      output: "import { Effect, pipe } from 'effect'; const answer = pipe(Effect.partition(files, readFile, {\n  concurrency: 1,\n}), Effect.runPromise);",
    },
    {
      code: `${IMPORT}const answer = Effect.runPromise(Effect.partition(files, readFile));`,
      errors: [ERROR],
      name: 'two names in a call that is run by Effect',
      output: `${IMPORT}const answer = Effect.runPromise(Effect.partition(files, readFile, {\n  concurrency: 1,\n}));`,
    },
    {
      code: `${IMPORT}const counted = Effect.map(Effect.partition(files, readFile), countOf);`,
      errors: [ERROR],
      name: 'two names in a call that is the effect a function of Effect works on',
      output: `${IMPORT}const counted = Effect.map(Effect.partition(files, readFile, {\n  concurrency: 1,\n}), countOf);`,
    },
    {
      code: `${IMPORT}const read = Effect.exit(Effect.partition(files, readFile));`,
      errors: [ERROR],
      name: 'two names in a call given to a function of one effect',
      output: `${IMPORT}const read = Effect.exit(Effect.partition(files, readFile, {\n  concurrency: 1,\n}));`,
    },
    {
      code: `${IMPORT}const runs = Effect.replicateEffect(emit, rounds + 1);`,
      errors: [ERROR],
      name: 'a replication of a computed count, which can be no options',
      output: `${IMPORT}const runs = Effect.replicateEffect(emit, rounds + 1, {\n  concurrency: 1,\n});`,
    },
  ],
  valid: [
    {
      code: "import { Effect, Function, pipe } from 'effect'; const read = [pipe(Effect.partition(readFile, options), after), Function.flow(Effect.partition(readFile, options), Effect.map(countOf)), Effect.flatMap(Effect.partition(readFile, options)), after(Effect.partition(readFile, options))];",
      name: 'the data-last form handed on as a function, its options a name',
    },
    {
      code: "import { Effect, pipe } from 'effect'; const reader = pipe(Effect.partition(readFile, options), Effect.succeed);",
      name: 'the data-last form that pipe makes the value of an effect',
    },
    {
      code: `${IMPORT}const parameters = Effect.partition(readFile, options).length;`,
      name: 'a property of the data-last form, which is a function',
    },
    {
      code: `${IMPORT}const thrice = Effect.replicateEffect(3, void 0);`,
      name: 'the data-last form of a replication without options, written out as void',
    },
    {
      code: `import { readFile } from './files.ts'; ${IMPORT}const readAll = (files) => Effect.partition(files, readFile);`,
      name: 'a gap on purpose: two names the file does not show, which may be the function and its options',
    },
    {
      code: `${IMPORT}const runs = [Effect.replicateEffect(emit, rounds), Effect.replicateEffect(emit, items.length)];`,
      name: 'a gap on purpose: a replication of two names, which may be the count and its options',
    },
  ],
});
