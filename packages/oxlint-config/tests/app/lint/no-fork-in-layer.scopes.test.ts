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
  return `const jobs = Layer.effect(Jobs, Effect.gen(function* () { const layerScope = yield* Effect.scope; const context = yield* Effect.context(); const state = { scope: layerScope }; return Jobs.of({ start: ${method} }); }));`;
};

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
