import { Array } from 'effect';

import { noForkInLayer } from '#src/app/lint/no-fork-in-layer.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'forkInLayer',
};

/**
 * A layer that captures its scope, its context and a state that holds the scope, and makes a service of one method as
 * given.
 */
const serviceOf = (method: string): string => {
  return `import { closeScope, makeRelease, OPTIONS, scopes } from './fork-options.ts'; const jobs = Layer.effect(Jobs, Effect.gen(function* () { const layerScope = yield* Effect.scope; const context = yield* Effect.context(); const state = { scope: layerScope }; return Jobs.of({ start: ${method} }); }));`;
};

// Two forms the rule's comment speaks of, reported before the rule read scopes, so these fail for no part of it.
ruleTester.run('house/no-fork-in-layer', noForkInLayer, {
  invalid: Array.map(['(job) => { const start = Effect.forkIn(layerScope); return job.pipe(start); }', '(job, callers) => Effect.forkIn(job, Context.get(callers, Scope.Scope))'], (method) => {
    return {
      code: serviceOf(method),
      errors: [ERROR],
      name: `a pin, not a proof: a named step, and a scope that is no name: ${method}`,
    };
  }),
  valid: [],
});

// Whose scope a method forks in.
ruleTester.run('house/no-fork-in-layer', noForkInLayer, {
  invalid: Array.map(
    [
      '(job) => Effect.forkIn(job, layerScope)',
      '(job) => Effect.forkIn(job, state.scope)',
      '(job) => Effect.forkIn(job, layerScope, { startImmediately: true })',
      '(job) => { const scope = layerScope; return Effect.forkIn(job, scope); }',
      '(job) => { const { scope } = state; return Effect.forkIn(job, scope); }',
      '(job) => { const scope = Context.get(context, Scope.Scope); return Effect.forkIn(job, scope); }',
      '(job) => { const scope = pipe(context, Context.get(Scope.Scope)); return Effect.forkIn(job, scope); }',
      '(job) => { const held = context; return Effect.forkScoped(job).pipe(Effect.provideContext(held)); }',
      '(job) => { const scope = layerScope; return Effect.forkScoped(job).pipe(Scope.provide(scope)); }',
      '(job) => Effect.gen(function* () { const scope = yield* Scope.make(); yield* Effect.forkIn(job, scope); })',
      '(job) => Effect.gen(function* () { const scope = yield* Scope.make(); yield* Effect.forkScoped(job).pipe(Scope.provide(scope)); })',
      '(job, options) => job.pipe(Effect.forkIn(layerScope, options))',
      '(job, options) => pipe(job, Effect.forkIn(layerScope, options))',
      '(job) => Effect.gen(function* () { const scope = yield* Scope.fork(layerScope); yield* Effect.forkIn(job, scope); })',
      "(job) => { const scope = Scope.forkUnsafe(state.scope, 'parallel'); return Effect.forkIn(job, scope); }",
      '(job) => Effect.gen(function* () { const scope = yield* Scope.fork(layerScope); yield* Effect.forkScoped(job).pipe(Scope.provide(scope)); })',
      '(job) => Effect.gen(function* () { const scope = yield* Effect.acquireRelease(Scope.make(), Function.constant(Effect.void)); yield* Effect.forkIn(job, scope); })',
      '(job) => Effect.gen(function* () { const scope = yield* Effect.acquireRelease(Scope.make(), Effect.log); yield* Effect.forkIn(job, scope); })',
      '(job) => Effect.gen(function* () { const scope = yield* Effect.acquireRelease(Scope.make(), Function.flow(Effect.log, Effect.asVoid)); yield* Effect.forkIn(job, scope); })',
      '(job) => Effect.gen(function* () { const scope = yield* Effect.acquireRelease(Scope.fork(layerScope), Function.constant(Effect.void)); yield* Effect.forkIn(job, scope); })',
      '(job) => Effect.gen(function* () { const scope = yield* Effect.acquireRelease(Scope.fork(layerScope), Effect.log); yield* Effect.forkIn(job, scope); })',
      '(job) => Effect.gen(function* () { const release = Function.constant(Effect.void); const scope = yield* Effect.acquireRelease(Scope.make(), release); yield* Effect.forkIn(job, scope); })',
      '(job) => Effect.gen(function* () { const scope = yield* Effect.acquireRelease(Scope.fork(layerScope), (made) => Effect.log(made)); yield* Effect.forkIn(job, scope); })',
      '(job) => Effect.gen(function* () { const outer = yield* Scope.make(); const inner = yield* Scope.fork(outer); yield* Effect.forkIn(job, inner); })',
    ],
    (method) => {
      return {
        code: serviceOf(method),
        errors: [ERROR],
        name: `a scope that outlives the call: ${method}`,
      };
    },
  ),
  valid: [
    {
      code: serviceOf('(job) => Effect.gen(function* () { const scope = yield* Scope.make(); yield* Effect.forkIn(job, scope); closeLater(scope); })'),
      name: 'a gap on purpose: a scope handed to another function, which may close it',
    },
    ...Array.map(
      [
        '(job, scope) => Effect.forkIn(job, scope, { startImmediately: true })',
        '(job, scope) => job.pipe(Effect.forkIn(scope, { startImmediately: true }))',
        '(job, options) => Effect.forkIn(job, options.scope)',
        '(job, options) => { const { scope } = options; return Effect.forkIn(job, scope); }',
        '(job) => Effect.gen(function* () { const scope = yield* Effect.scope; yield* Effect.forkIn(job, scope); })',
        '(job) => Effect.gen(function* () { const scope = yield* Scope.make(); yield* Effect.forkIn(job, scope); yield* Scope.close(scope, Exit.void); })',
        '(job) => Effect.gen(function* () { const scope = yield* Scope.make(); yield* Effect.addFinalizer((exit) => Scope.close(scope, exit)); yield* Effect.forkIn(job, scope); })',
        '(job) => Effect.gen(function* () { const scope = yield* Scope.make(); yield* Effect.forkIn(job, scope); return scope; })',
        '(job, scope) => job.pipe(Effect.forkIn(scope, OPTIONS))',
        '(job, scope) => pipe(job, Effect.forkIn(scope, OPTIONS))',
        '(job, outer) => Effect.gen(function* () { const scope = yield* Scope.fork(outer); yield* Effect.forkIn(job, scope); })',
        '(job) => Effect.gen(function* () { const scope = yield* Effect.acquireRelease(Scope.make(), (made, exit) => Scope.close(made, exit)); yield* Effect.forkIn(job, scope); })',
        '(job) => Effect.gen(function* () { const scope = yield* Effect.acquireRelease(Scope.fork(layerScope), Scope.close); yield* Effect.forkIn(job, scope); })',
        '(job) => Effect.gen(function* () { const scope = yield* Effect.acquireRelease(Scope.make(), closeScope); yield* Effect.forkIn(job, scope); })',
        '(job) => Effect.gen(function* () { const scope = yield* Effect.acquireRelease(Scope.make(), scopes.close); yield* Effect.forkIn(job, scope); })',
        '(job) => Effect.gen(function* () { const scope = yield* Effect.acquireRelease(Scope.make(), makeRelease()); yield* Effect.forkIn(job, scope); })',
        '(job) => Effect.gen(function* () { const release = (made, exit) => Scope.close(made, exit); const scope = yield* Effect.acquireRelease(Scope.make(), release); yield* Effect.forkIn(job, scope); })',
        '(job) => Effect.gen(function* () { const scope = yield* Scope.make().pipe(Effect.tap((made) => Effect.addFinalizer((exit) => Scope.close(made, exit)))); yield* Effect.forkIn(job, scope); })',
        '(job) => Effect.gen(function* () { const own = yield* Effect.context(); yield* Effect.forkScoped(job).pipe(Effect.provideContext(own)); })',
      ],
      (method) => {
        return {
          code: serviceOf(method),
          name: `a scope of the caller, or one that ends with the call: ${method}`,
        };
      },
    ),
  ],
});
