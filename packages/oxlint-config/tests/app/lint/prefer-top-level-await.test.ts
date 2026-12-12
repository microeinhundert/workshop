import { preferTopLevelAwait } from '#src/app/lint/prefer-top-level-await.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a promise chain.
 */
const CHAIN = {
  messageId: 'promiseChain',
};

/**
 * The diagnostic of an async IIFE.
 */
const IIFE = {
  messageId: 'asyncIife',
};

/**
 * The diagnostic of a call of an async function.
 */
const ASYNC_CALL = {
  messageId: 'asyncCall',
};

ruleTester.run('house/prefer-top-level-await', preferTopLevelAwait, {
  invalid: [
    {
      code: "const response = fetch('/'); response.catch(() => { return 1; });",
      errors: [CHAIN],
      name: "a promise's catch at module top level",
    },
    {
      code: "fetch('/').then(() => { return 1; }).catch(() => { return 2; }).finally(() => { return 3; });",
      errors: [CHAIN],
      name: 'a promise chain, reported once',
    },
    {
      code: "const loaded = import('./cli.ts'); loaded.catch(() => { return 1; });",
      errors: [CHAIN],
      name: 'a chain on a promise bound from a dynamic import, which is no direct import chain',
    },
    {
      code: "export const body = fetch('/').then((response) => { return response.text(); });",
      errors: [CHAIN],
      name: 'a promise chain in a top-level initializer',
    },
    {
      code: "fetch('/')?.then(() => { return 1; });",
      errors: [CHAIN],
      name: 'an optional promise chain',
    },
    {
      code: "import { Effect } from 'effect'; const response = fetch('/'); response.catch(Effect.log);",
      errors: [CHAIN],
      name: 'the catch of a promise that is given an Effect function',
    },
    {
      code: 'void (async () => { await 1; })();',
      errors: [IIFE],
      name: 'an async arrow function called at once',
    },
    {
      code: '(async function main() { await 1; })();',
      errors: [IIFE],
      name: 'an async function expression called at once',
    },
    {
      code: 'async function main() { await 1; } main();',
      errors: [ASYNC_CALL],
      name: 'an async function declaration called as a statement',
    },
    {
      code: 'const main = async () => { await 1; }; main();',
      errors: [ASYNC_CALL],
      name: 'an async arrow function called as a statement',
    },
  ],
  valid: [
    "import { Effect } from 'effect'; export const run = Effect.tryPromise(() => { return fetch('/'); }).pipe(Effect.catch(() => { return Effect.void; }));",
    "import { Effect } from 'effect'; export const run = Effect.catch(Effect.void, () => { return Effect.void; });",
    "import * as Fx from 'effect/Effect'; export const run = Fx.void.pipe(Fx.catch(() => { return Fx.void; }));",
    "import { Stream } from 'effect'; export const run = Stream.empty.pipe(Stream.catch(() => { return Stream.empty; }));",
    "import { Effect } from 'effect'; export const run = Effect.void.pipe(Effect.ensuring(Effect.void));",
    "const load = () => { return fetch('/').then(() => { return 1; }); };",
    "export const response = await fetch('/');",
    "const response = fetch('/'); export const handler = response.then;",
    'async function main() { await 1; } export const done = main();',
    'const main = () => { return 1; }; main();',
    "import('./cli.ts').catch((cause) => { process.exitCode = 1; });",
    "import('./cli.ts').then((cli) => { return cli.run(); }).catch(() => { return 1; });",
  ],
});
