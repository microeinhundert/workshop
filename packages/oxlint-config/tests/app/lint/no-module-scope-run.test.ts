import { noModuleScopeRun } from '#src/app/lint/no-module-scope-run.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each run at module scope reports.
 */
const ERROR = {
  messageId: 'moduleScopeRun',
};

ruleTester.run('studio/no-module-scope-run', noModuleScopeRun, {
  invalid: [
    {
      code: "import * as Fx from 'effect/Effect'; const observed = Fx.runSync(decodeObserved(JSON_TEXT));",
      errors: [ERROR],
      name: 'a namespace import of a subpath',
    },
    {
      code: "import { Effect } from 'effect'; const observed = Effect.runSync(decodeObserved(JSON_TEXT));",
      errors: [ERROR],
    },
    {
      code: "import { Effect } from 'effect'; const draft = decodeDraft(text).pipe(Effect.runSync);",
      errors: [ERROR],
    },
    {
      code: "import { Effect } from 'effect'; const fixture = await Effect.runPromise(seed);",
      errors: [ERROR],
    },
    {
      code: "import { runSync } from 'effect/Effect'; const observed = runSync(decodeObserved(JSON_TEXT));",
      errors: [ERROR],
    },
    {
      code: "import { pipe } from 'effect'; import { runSync } from 'effect/Effect'; const draft = pipe(decodeDraft(text), runSync);",
      errors: [ERROR],
    },
    {
      code: "import * as effect from 'effect'; const observed = effect.Effect.runSync(decodeObserved(JSON_TEXT));",
      errors: [ERROR],
    },
    {
      code: "import { describe, it } from '@effect/vitest'; import { Effect } from 'effect'; describe('Drafts', () => { const draft = Effect.runSync(seed); it('reads', read); });",
      errors: [ERROR],
    },
    {
      code: "import { describe } from '@effect/vitest'; import { Effect } from 'effect'; describe('Drafts', () => { describe('copy', () => { const draft = decodeDraft(text).pipe(Effect.runSync); }); });",
      errors: [ERROR],
    },
    {
      code: "import { layer } from '@effect/vitest'; import { Effect } from 'effect'; layer(TestLayer)('Drafts', (it) => { const draft = Effect.runSync(seed); });",
      errors: [ERROR],
    },
  ],
  valid: [
    "import { Effect } from 'effect'; const answer = () => { return Effect.runPromise(respond(request)); };",
    "import { Effect } from 'effect'; const stub = { get: (key: string) => { return Effect.runSync(read(key)); } };",
    "import { Effect } from 'effect'; const observed = decodeObserved(JSON_TEXT); it.effect('reads', () => { return observed; });",
    'const observed = runtime.runSync(decodeObserved(JSON_TEXT));',
    "import { Effect, flow } from 'effect'; class Bucket { readonly get = flow((key: string) => { return read(key); }, Effect.runPromise); }",
    "import { runPromise } from 'effect/Effect'; const run = runPromise;",
    "import { describe, it } from '@effect/vitest'; import { Effect } from 'effect'; describe('Drafts', () => { it('reads', () => { return Effect.runPromise(read); }); });",
    "import { beforeAll, describe } from '@effect/vitest'; import { Effect } from 'effect'; describe('Drafts', () => { beforeAll(() => { return Effect.runPromise(seed); }); });",
  ],
});
