import { predicateName } from '#src/app/lint/predicate-name.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a predicate with the given name, whose first word is no verb in the present tense.
 */
const errorFor = (name: string, word: string) => {
  return {
    data: {
      name,
      word,
    },
    messageId: 'predicateName',
  };
};

ruleTester.run('house/predicate-name', predicateName, {
  invalid: [
    {
      code: 'const wasEnded = (run: Run): boolean => { return check(run); };',
      errors: [errorFor('wasEnded', 'was')],
      name: 'the past tense of is, on a function annotated as a boolean',
    },
    {
      code: 'const ranOut: Predicate.Predicate<Run> = Option.exists(guard);',
      errors: [errorFor('ranOut', 'ran')],
      name: 'the past tense of another verb, on a binding annotated as a predicate',
    },
    {
      code: 'const unfinished: Predicate.Refinement<Run, Unfinished> = guard;',
      errors: [errorFor('unfinished', 'unfinished')],
      name: 'a participle, on a binding annotated as a refinement',
    },
    {
      code: 'const onlyFiles = (words: readonly string[]) => { return Array.every(words, isFile); };',
      errors: [errorFor('onlyFiles', 'only')],
      name: 'an adverb, on a function that returns the answer of an Effect function',
    },
    {
      code: 'const sameLine = (first: Word, second: Word) => { return first.line === second.line; };',
      errors: [errorFor('sameLine', 'same')],
      name: 'an adjective, on a function that returns a comparison',
    },
    {
      code: 'function inScope(path: string): boolean { return check(path); }',
      errors: [errorFor('inScope', 'in')],
      name: 'a preposition, on a function declaration',
    },
    {
      code: 'const textNode = (node: Node): node is TextNode => { return check(node); };',
      errors: [errorFor('textNode', 'text')],
      name: 'a noun, on a type predicate',
    },
    {
      code: 'const holdRuns = (runs: Runs) => { return runs.first && isRun(runs.first); }; const match = (run: Run) => !run.isOpen;',
      errors: [errorFor('match', 'match')],
      name: 'the base form of a verb; a value that is no boolean as written is left alone',
    },
    {
      code: 'const kept = (path: string) => { if (isIgnored(path)) { return false; } return path.pipe(String.startsWith(ROOT)); };',
      errors: [errorFor('kept', 'kept')],
      name: 'a function whose every return answers',
    },
    {
      code: 'const olderThan = (other: Version) => { return (version: Version) => { return version.major < other.major; }; };',
      errors: [errorFor('olderThan', 'older')],
      name: 'a function that builds a predicate',
    },
    {
      code: "import { type Predicate, pipe } from 'effect'; const newerThan = (other: Version): Predicate.Predicate<Version> => { return make(other); };",
      errors: [errorFor('newerThan', 'newer')],
      name: 'a function annotated to build a predicate',
    },
    {
      code: "import { pipe, Predicate } from 'effect'; export const listed = pipe(isOpen, Predicate.and(isKnown));",
      errors: [errorFor('listed', 'listed')],
      name: 'a predicate a module joins from others',
    },
    {
      code: 'const among = (runs: Runs, run: Run) => { return Array.containsWith(isSameRun)(runs, run); };',
      errors: [errorFor('among', 'among')],
      name: 'the answer of a function that takes its equivalence first',
    },
    {
      code: 'const kept = (runs: Runs) => { return runs.pipe(Array.containsWith(isSameRun)(FIRST)); };',
      errors: [errorFor('kept', 'kept')],
      name: 'such a function as the last step of a pipe',
    },
    {
      code: 'const textual = (value: unknown) => { return Schema.is(Text)(value); };',
      errors: [errorFor('textual', 'textual')],
      name: 'the guard of a schema, called where it is built',
    },
    {
      code: 'const process = (run: Run): boolean => { return check(run); };',
      errors: [errorFor('process', 'process')],
      name: 'a word that ends in s and is no verb form',
    },
    {
      code: 'const useNear = (run: Run): boolean => { return check(run); };',
      errors: [
        {
          data: {
            name: 'useNear',
            word: 'near',
          },
          messageId: 'hookName',
        },
      ],
      name: 'a hook whose name after use starts with no verb',
    },
    {
      code: 'function useDrawn(run: Run): boolean { return check(run); }',
      errors: [
        {
          message:
            '`useDrawn` is a hook whose name after `use` starts with `drawn`, which is no verb in the present tense. Keep the `use` and name what the answer says: `useIs…`, `useHas…`, `useCan…`, `useMay…`, `useShould…`, or `use` and another verb in the third person (`useMatches`). So `useNear` is `useIsNear`.',
        },
      ],
      name: 'the message of a hook, which keeps the use in what it suggests',
    },
    {
      code: 'const userNear = (run: Run): boolean => { return check(run); };',
      errors: [errorFor('userNear', 'user')],
      name: 'a word that only begins with the letters of use',
    },
    {
      code: 'const useURLReady = (run: Run): boolean => { return check(run); };',
      errors: [
        {
          data: {
            name: 'useURLReady',
            word: 'url',
          },
          messageId: 'hookName',
        },
      ],
      name: 'a hook whose name after use starts with an acronym, which is one word',
    },
    {
      code: 'const use3DReady = (run: Run): boolean => { return check(run); };',
      errors: [
        {
          data: {
            name: 'use3DReady',
            word: '3',
          },
          messageId: 'hookName',
        },
      ],
      name: 'a hook with a digit after use, which React takes for a hook',
    },
  ],
  valid: [
    'const isOpen = (run: Run): boolean => { return check(run); };',
    // A hook is judged by its name after `use`; `uses` is a verb of its own.
    'const useIsNear = (run: Run): boolean => { return check(run); };',
    'const useCanWrite = (run: Run): boolean => { return check(run); };',
    'const usesTabs = (run: Run): boolean => { return check(run); };',
    // Known limit: a plural noun reads as a verb, after `use` as anywhere.
    'const useTabs = (run: Run): boolean => { return check(run); };',
    // Known limit: an acronym that ends like a verb in the third person (`tls`, `dns`) reads as one, as in `tlsReady`.
    'const useTLSReady = (run: Run): boolean => { return check(run); };',
    'const hasRoom = (run: Run) => { return run.size < LIMIT; };',
    'const shouldRetry: Predicate.Predicate<Run> = Option.exists(guard);',
    'const areEqual = (first: Run, second: Run) => { return first === second; };',
    'const haveChanged = (lines: Lines, change: Change) => { return Array.some(lines, isIn(change)); };',
    'const canWrite = (run: Run): boolean => { return check(run); };',
    'const mayHoldOption = (run: Run): boolean => { return check(run); };',
    'const namesFiles = (words: readonly string[]) => { return Array.some(words, isFile); };',
    'const matches = (path: string): boolean => { return check(path); };',
    'const startsWithEffect = pipe(isCall, Predicate.or(isPipe));',
    // No predicate: another type, a value, a list and an assertion.
    'const sameLine = (first: Word) => { return first.line; };',
    'const nameOf = (run: Run) => { return run.name || isOpen(run); };',
    'const describe = (run: Run) => { if (isOpen(run)) { return true; } return run.name; };',
    'const kept = Array.filter(runs, isOpen);',
    'const requireRun = (value: Run): asserts value is Open => { check(value); };',
    'const step = (run: Run) => { check(run); };',
    // A boolean value of a function, and one a module holds.
    'const run = () => { const found = Array.some(runs, isOpen); return use(found); };',
    'const IN_BROWSER = Predicate.hasProperty(host, "document");',
    // The key of an object is often fixed by what reads it.
    'const handlers = { filter: (run: Run): boolean => { return check(run); } };',
    "import { Predicate } from 'other'; const open: Predicate.Predicate<Run> = guard;",
  ],
});
