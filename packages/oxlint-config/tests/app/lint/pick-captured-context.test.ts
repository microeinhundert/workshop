import { pickCapturedContext } from '#src/app/lint/pick-captured-context.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'pickCapturedContext',
};

ruleTester.run('studio/pick-captured-context', pickCapturedContext, {
  invalid: [
    {
      code: "import { Effect, pipe } from 'effect'; const provided = pipe(Effect.context<Ports>(), Effect.map((context) => Effect.provideContext(run, context)));",
      errors: [ERROR],
      name: 'a handler of the pipe function',
    },
    {
      code: "import { Effect, pipe } from 'effect'; const provided = pipe(Effect.context<Ports>(), Effect.flatMap((context) => Effect.provide(run, context as never)));",
      errors: [ERROR],
      name: 'a context provided through a type assertion',
    },
    {
      code: 'const make = Effect.gen(function* () { const services = yield* Effect.context<Ports>(); return Effect.provide(run, services satisfies Context.Context<Ports>); });',
      errors: [ERROR],
      name: 'a context provided through satisfies',
    },
    {
      code: 'const layer = Effect.map(Effect.context<Ports>(), (context) => Layer.syncContext(() => context as Context.Context<Ports>));',
      errors: [ERROR],
      name: 'a thunk returning a context through a type assertion',
    },
    {
      code: "import { Effect as Fx, Layer as L } from 'effect'; const layer = Fx.map(Fx.context<Ports>(), (context) => L.syncContext(() => context));",
      errors: [ERROR],
      name: 'aliased imports',
    },
    {
      code: 'const layer = Effect.map(Effect.context<Ports>(), (context) => Layer.syncContext(() => context));',
      errors: [ERROR],
    },
    {
      code: 'const streamed = Effect.map(Effect.context<Ports>(), (context) => Stream.provide(run, context));',
      errors: [ERROR],
    },
    {
      code: 'const channeled = Effect.map(Effect.context<Ports>(), (context) => Channel.provide(run, context));',
      errors: [ERROR],
    },
    {
      code: 'const layer = Layer.effectContext(Effect.context<Ports>());',
      errors: [ERROR],
    },
    {
      code: 'const provided = Effect.context<Ports>().pipe(Effect.andThen((context) => Effect.provideContext(run, context)));',
      errors: [ERROR],
    },
    {
      code: 'const provided = Effect.context<Ports>().pipe(Effect.tap((context) => Effect.provideContext(run, context)));',
      errors: [ERROR],
    },
    {
      code: 'const once = Effect.fnUntraced(function* <Requirements>() { return yield* Effect.contextWith((context: Context.Context<Requirements>) => Effect.succeed(Effect.provideContext(run, context))); });',
      errors: [ERROR],
    },
    {
      code: 'const provided = Effect.map(Effect.context<Ports>(), (context) => Sink.provideContext(run, context));',
      errors: [ERROR],
    },
    {
      code: 'const ports = Effect.map(Effect.context<Ports>(), (context) => Effect.provideContext(run, context));',
      errors: [ERROR],
    },
    {
      code: 'const ports = Effect.context<Ports>().pipe(Effect.flatMap((context) => Effect.succeed(run.pipe(Effect.provideContext(context)))));',
      errors: [ERROR],
    },
    {
      code: 'const provided = Effect.contextWith((context: Context.Context<Ports>) => Effect.succeed(Effect.provide(run, context)));',
      errors: [ERROR],
    },
    {
      code: 'const make = Effect.gen(function* () { return run.pipe(Effect.provideContext(yield* Effect.context<Ports>())); });',
      errors: [ERROR],
    },
    {
      code: 'const streamed = Effect.map(Effect.context<Ports>(), (context) => Stream.provideContext(run, context));',
      errors: [ERROR],
    },
    {
      code: 'const channeled = Effect.map(Effect.context<Ports>(), (context) => Channel.provideContext(run, context));',
      errors: [ERROR],
    },
    {
      code: 'const layer = Layer.effect(Ports, Effect.map(Effect.context<Ports>(), (context) => Layer.succeedContext(context)));',
      errors: [ERROR],
    },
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
      code: 'const make = Effect.gen(function* () { const platform = yield* Effect.context<Platform>(); return Effect.provide(run, platform); });',
      errors: [ERROR],
    },
  ],
  valid: [
    'const make = Effect.gen(function* () { const services = yield* Effect.context<Ports>(); return Layer.effectContext(Effect.succeed(services)); });',
    'const layer = Effect.map(Effect.context<Ports>(), (context) => Layer.syncContext(() => { return context; }));',
    'const layer = Effect.map(Effect.context<Ports>(), (context) => Effect.sync(() => context));',
    'const provided = Effect.context<Ports>().pipe(Effect.matchEffect({ onSuccess: (context) => Effect.provideContext(run, context) }));',
    'const provided = Effect.context<Ports>().pipe(Effect.onExit(cleanup), Effect.map((context) => Effect.provideContext(run, context)));',
    'const openedUserData = Layer.effect(UserData, Effect.map(Effect.context<UserPorts>(), (ports) => UserData.of({ open: () => Effect.succeed(ports) })));',
    'const once = Effect.fnUntraced(function* <Requirements>(other: Effect.Effect<unknown, never, Requirements>) { const context = yield* Effect.context<Requirements>(); return yield* other.pipe(Effect.provideContext(context)); });',
    'const make = Effect.gen(function* () { const platform = yield* Effect.map(Effect.context<Platform>(), Context.pick(Spawner, Path)); return { run: (spec) => run(spec).pipe(Effect.provide(platform)) }; });',
    'const make = Effect.gen(function* () { const services = yield* Effect.context<Services>(); return { run: (callback) => Effect.runPromiseWith(services)(callback) }; });',
    'const make = Effect.gen(function* () { const services = yield* Effect.context<Services>(); const picked = Context.pick(Path)(services); return Effect.provide(run, picked); });',
    'const ports = Effect.map(Effect.context<Ports>(), (context) => Effect.provideContext(run, context.pipe(Context.pick(Path))));',
    'const ports = Effect.map(Effect.context<Ports>(), (context) => Context.get(context, Path));',
    'const ports = Effect.contextWith((context: Context.Context<Ports>) => Effect.succeed(Context.get(context, Path)));',
    'const ports = Effect.context<Ports>().pipe(Effect.map(Context.pick(Path)), Effect.map((context) => Effect.provideContext(run, context)));',
    'const make = Effect.gen(function* () { const ports = yield* Effect.map(Effect.context<Ports>(), Context.pick(Path)); return Stream.provideContext(run, ports); });',
    'const make = Effect.gen(function* () { const requirements = yield* Effect.context<Path>(); return Effect.runPromiseWith(requirements); });',
  ],
});
