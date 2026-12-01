import { noRedundantSuspend } from '#src/app/lint/no-redundant-suspend.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each `Effect.suspend` of an already lazy constructor reports.
 */
const ERROR = {
  messageId: 'redundantSuspend',
};

ruleTester.run('studio/no-redundant-suspend', noRedundantSuspend, {
  invalid: [
    {
      code: "import { Effect } from 'effect'; const page = Effect.suspend(() => { return Effect.tryPromise(() => { return fetch('/'); }); });",
      errors: [ERROR],
      name: 'a thunk that returns Effect.tryPromise',
    },
    {
      code: "import { Effect } from 'effect'; const page = Effect.suspend(() => Effect.promise(() => fetch('/')));",
      errors: [ERROR],
      name: 'an expression-bodied thunk that returns Effect.promise',
    },
    {
      code: "import { Effect } from 'effect'; const parsed = Effect.suspend(() => { return Effect.try(() => { return JSON.parse(text); }); });",
      errors: [ERROR],
      name: 'a thunk that returns Effect.try',
    },
    {
      code: "import { Effect } from 'effect'; const now = Effect.suspend(() => { return Effect.sync(() => { return Date.now(); }); });",
      errors: [ERROR],
      name: 'a thunk that returns Effect.sync',
    },
    {
      code: "import { Effect } from 'effect'; const program = Effect.suspend(() => { return Effect.gen(function* () { yield* Effect.void; }); });",
      errors: [ERROR],
      name: 'a thunk that returns Effect.gen',
    },
    {
      code: "import * as Fx from 'effect/Effect'; const now = Fx.suspend(() => { return Fx.sync(() => { return 1; }); });",
      errors: [ERROR],
      name: 'the Effect module under another name',
    },
    {
      code: "import { Effect } from 'effect'; const page = Effect.suspend(() => { return Effect.tryPromise({ catch: (cause) => { return cause; }, try: () => { return fetch('/'); } }); });",
      errors: [ERROR],
      name: 'Effect.tryPromise with an object of functions',
    },
  ],
  valid: [
    "import { Effect } from 'effect'; const page = Effect.suspend(() => { return Effect.tryPromise(() => { return fetch('/'); }).pipe(Effect.catch(() => { return Effect.void; })); });",
    "import { Cause, Effect } from 'effect'; export const socialCardPng = Effect.suspend(() => { return Effect.tryPromise({ catch: Cause.die, try: () => { return render(); } }).pipe(Effect.catch(Effect.failCause)); });",
    "import { Effect } from 'effect'; const page = Effect.suspend(() => { return Effect.tryPromise(() => { return fetch('/'); }).pipe(Effect.catch(Effect.failCause), Effect.withSpan('page')); });",
    "import { Effect } from 'effect'; const loop = Effect.suspend(() => { return Effect.sync(() => { return tick(); }).pipe(Effect.andThen(loop)); });",
    "import { Effect } from 'effect'; const run = Effect.suspend(() => { return Effect.sync(() => { return read(); }).pipe(withFreshRegistry); });",
    "import { Effect } from 'effect'; const run = Effect.suspend(() => { return Effect.sync(() => { return read(); }).pipe((effect) => { return withRegistry(effect, freshRegistry()); }); });",
    "import { Effect } from 'effect'; const page = Effect.tryPromise(() => { return fetch('/'); });",
    "import { Effect } from 'effect'; const next = Effect.suspend(() => { if (isSpent()) { return Effect.void; } return Effect.sync(spend); });",
    "import { Effect } from 'effect'; const next = Effect.suspend(() => { return isSpent() ? Effect.void : Effect.fail(spent); });",
    "import { Effect } from 'effect'; const result = Effect.suspend(() => { return Effect.fromResult(operation()); });",
    "import { Effect } from 'effect'; const status = Effect.suspend(() => { return readStatus(); });",
    "import { Effect } from 'effect'; const run = Effect.suspend(() => { return Effect.provideService(testCase, Registry, freshRegistry()); });",
    "import { Effect } from 'effect'; const page = Effect.suspend(() => { const url = current(); return Effect.tryPromise(() => { return fetch(url); }); });",
    "import { Effect } from 'other'; const page = Effect.suspend(() => { return Effect.tryPromise(() => { return fetch('/'); }); });",
    "import { Effect } from 'effect'; const loop = (n: number) => Effect.suspend(() => { return Effect.sync(tick).pipe(Effect.andThen(loop(n + 1))); });",
    "import { Effect } from 'effect'; const run = Effect.suspend(() => { return Effect.sync(() => { return read(); }).pipe(Effect.provideService(Registry, freshRegistry())); });",
    "import { Effect } from 'effect'; const now = Effect.suspend(() => { return Effect.sync(tick); });",
    "import { Effect } from 'effect'; const page = Effect.suspend(() => { return Effect.tryPromise({ catch: toFailure(), try: () => { return fetch('/'); } }); });",
    "import { Effect } from 'effect'; const page = Effect.suspend(() => { return Effect.tryPromise(() => { return fetch('/'); }).pipe(retried()); });",
    "import { Effect } from 'effect'; const page = Effect.suspend(() => { return Effect.tryPromise(() => { return fetch('/'); }).pipe(Effect.timeout(limit())); });",
  ],
});
