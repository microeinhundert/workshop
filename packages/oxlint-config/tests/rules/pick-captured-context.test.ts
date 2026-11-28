import { ruleTester } from '#src/rule-tester.ts';
import { pickCapturedContext } from '#src/rules/pick-captured-context.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'pickCapturedContext',
};

ruleTester.run('studio/pick-captured-context', pickCapturedContext, {
  invalid: [
    {
      code: 'const once = Effect.fnUntraced(function* <Requirements>(other) { const context = yield* Effect.context<Platform>(); return yield* other.pipe(Effect.provideContext(context)); });',
      errors: [ERROR],
    },
    {
      code: 'const make = Effect.gen(function* () { const platform = yield* Effect.context<Platform>(); return { run: (spec) => run(spec).pipe(Effect.provide(platform)) }; });',
      errors: [ERROR],
    },
    {
      code: 'const make = Effect.gen(function* () { const platform = yield* Effect.context<Platform>(); return { run: (spec) => Effect.provideContext(run(spec), platform) }; });',
      errors: [ERROR],
    },
    {
      code: 'const platform = Effect.context<Platform>(); const provided = Effect.provide(run, platform);',
      errors: [ERROR],
    },
  ],
  valid: [
    'const once = Effect.fnUntraced(function* <Requirements>(other: Effect.Effect<unknown, never, Requirements>) { const context = yield* Effect.context<Requirements>(); return yield* other.pipe(Effect.provideContext(context)); });',
    'const make = Effect.gen(function* () { const platform = yield* Effect.map(Effect.context<Platform>(), Context.pick(Spawner, Path)); return { run: (spec) => run(spec).pipe(Effect.provide(platform)) }; });',
    'const make = Effect.gen(function* () { const services = yield* Effect.context<Services>(); return { run: (callback) => Effect.runPromiseWith(services)(callback) }; });',
    'const make = Effect.gen(function* () { const services = yield* Effect.context<Services>(); const picked = Context.pick(Path)(services); return Effect.provide(run, picked); });',
    'const ports = Effect.map(Effect.context<Ports>(), (context) => Effect.provideContext(run, context));',
  ],
});
