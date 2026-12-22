import { noForkInLayer } from '#src/app/lint/no-fork-in-layer.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'forkInLayer',
};

ruleTester.run('house/no-fork-in-layer', noForkInLayer, {
  invalid: [
    {
      code: 'const poller = Layer.effectDiscard(Effect.matchEffect(connect, { onFailure: () => Effect.void, onSuccess: (socket) => Effect.forkScoped(read(socket)) }));',
      errors: [ERROR],
      name: 'a handler of an effect the layer runs',
    },
    {
      code: 'const jobs = Layer.succeed(Jobs, Jobs.of({ start: (job) => Effect.forkDetach(job) }));',
      errors: [ERROR],
      name: 'a method that leaves its fiber in the runtime',
    },
    {
      code: 'const jobs = Layer.effect(Jobs, Effect.gen(function* () { const scope = yield* Effect.scope; return Jobs.of({ start: (job) => Effect.forkScoped(job).pipe(Scope.provide(scope)) }); }));',
      errors: [ERROR],
      name: 'a method that forks in the scope of the layer',
    },
    {
      code: "const jobs = Layer.effect(Jobs, Effect.gen(function* () { const scope = yield* Effect.scope; return Jobs.of({ start: Effect.fn('Jobs.start')(function* (job) { yield* Effect.forkScoped(job); }, Scope.provide(scope)) }); }));",
      errors: [ERROR],
      name: 'a method written as Effect.fn whose last step gives it the scope of the layer',
    },
    {
      code: 'const jobs = Layer.effect(Jobs, Effect.gen(function* () { const scope = yield* Effect.scope; return Jobs.of({ start: (job) => { const started = Effect.forkScoped(job); return Effect.provideService(started, Scope.Scope, scope); } }); }));',
      errors: [ERROR],
      name: 'a method that gives the scope of the layer as a service, to a named effect',
    },
    {
      code: 'const jobs = Layer.effect(Jobs, Effect.gen(function* () { const context = yield* Effect.context(); return Jobs.of({ start: (job) => Effect.forkScoped(job).pipe(Effect.provideContext(context)) }); }));',
      errors: [ERROR],
      name: 'a method that gives the captured context of the layer, which holds its scope',
    },
    {
      code: 'const watcher = Layer.effectDiscard(Effect.gen(function* () { const handlers = { onChange: (file) => Effect.forkScoped(build(file)) }; yield* handlers.onChange(first); }));',
      errors: [ERROR],
      name: 'a function of an object that the layer calls itself',
    },
    {
      code: 'const watcher = Layer.effectDiscard(Effect.gen(function* () { const handlers = { onChange: (file) => Effect.forkScoped(build(file)) }; yield* Effect.forEach(files, handlers.onChange, { concurrency: 1 }); }));',
      errors: [ERROR],
      name: 'a function of an object that the layer hands to a function of Effect',
    },
    {
      code: 'const jobs = Layer.effect(Jobs, Effect.gen(function* () { const service = Jobs.of({ start: (job) => Effect.forkChild(job) }); yield* service.start(first); return service; }));',
      errors: [ERROR],
      name: 'a method of the service that the layer calls itself',
    },
    {
      code: "import { Effect as Fx, Layer as L } from 'effect'; const log = L.effectDiscard(Fx.gen(function* () { yield* Stream.runForEach(events, logEvent).pipe(Fx.forkScoped); }));",
      errors: [ERROR],
      name: 'aliased imports',
    },
    {
      code: 'const log = Layer.effectDiscard(Effect.gen(function* () { yield* Stream.runForEach(events, logEvent).pipe(Effect.forkScoped); }));',
      errors: [ERROR],
    },
    {
      code: 'const log = Layer.effectDiscard(Effect.gen(function* () { yield* Stream.runForEach(events, record).pipe(Effect.forkScoped); }));',
      errors: [
        {
          message:
            'A fiber forked while a layer is built runs for the lifetime of the runtime, outside every request. Do the work in the request that causes it. A fiber that serves a resource the layer owns (the reader of its connection) is forked by the function that opens the resource, in the resource’s scope, never in the layer.',
        },
      ],
      name: 'the message names the fork that is allowed',
    },
    {
      code: 'const poller = Layer.effect(Poller, Effect.gen(function* () { const fiber = yield* Effect.forkDetach(poll); return { fiber }; }));',
      errors: [ERROR],
    },
    {
      code: 'const started = Layer.effectDiscard(Effect.forkChild(Effect.forever(tick)));',
      errors: [ERROR],
    },
    {
      code: 'const started = Effect.forkScoped(Effect.forever(tick)).pipe(Layer.effectDiscard);',
      errors: [ERROR],
      name: 'a fork piped into a layer',
    },
    {
      code: "import { Effect, Layer, pipe } from 'effect'; const started = pipe(Effect.forkScoped(Effect.forever(tick)), Layer.effectDiscard);",
      errors: [ERROR],
      name: 'a fork handed to a layer through pipe',
    },
    {
      code: 'const watcher = Layer.effectDiscard(Effect.gen(function* () { const fibers = yield* FiberSet.make(); yield* FiberSet.run(fibers, watch); }));',
      errors: [ERROR],
      name: 'a fiber set run',
    },
    {
      code: 'const watcher = Layer.effectDiscard(Effect.gen(function* () { const fibers = yield* FiberSet.make(); const run = yield* FiberSet.runtime(fibers)(); run(watch); }));',
      errors: [ERROR],
      name: 'a fiber set runtime',
    },
    {
      code: 'const watcher = Layer.effectDiscard(Effect.gen(function* () { const run = yield* FiberSet.makeRuntime(); run(watch); }));',
      errors: [ERROR],
      name: 'a fiber set makeRuntime',
    },
    {
      code: 'const watcher = Layer.effectDiscard(Effect.gen(function* () { const run = yield* FiberHandle.makeRuntimePromise(); void run(watch); }));',
      errors: [ERROR],
      name: 'a fiber handle makeRuntimePromise',
    },
    {
      code: 'const watcher = Layer.effectDiscard(Effect.gen(function* () { const fibers = yield* FiberMap.make(); const run = yield* FiberMap.runtimePromise(fibers)(); void run(key, watch); }));',
      errors: [ERROR],
      name: 'a fiber map runtimePromise',
    },
    {
      code: 'const watcher = Layer.effectDiscard(Effect.gen(function* () { const fibers = yield* FiberMap.make(); yield* FiberMap.run(fibers, key, watch); }));',
      errors: [ERROR],
      name: 'a fiber map run',
    },
    {
      code: 'const watcher = Layer.effectDiscard(Effect.gen(function* () { const fiber = yield* FiberHandle.make(); yield* FiberHandle.run(fiber, watch); }));',
      errors: [ERROR],
      name: 'a fiber handle run',
    },
  ],
  valid: [
    {
      code: 'const jobs = Layer.succeed(Jobs, Jobs.of({ start: (job) => Effect.forkScoped(job) }));',
      name: 'a method of the service, which forks in the scope of its caller',
    },
    {
      code: "const jobs = Layer.effect(Jobs, Effect.gen(function* () { const queue = yield* Queues; return Jobs.of({ start: Effect.fn('Jobs.start')(function* (job) { return yield* Effect.forkChild(queue.run(job)); }) }); }));",
      name: 'a method written as Effect.fn',
    },
    {
      code: 'const jobs = Layer.succeed(Jobs, Jobs.of({ run: (job) => Effect.gen(function* () { const scope = yield* Scope.make(); yield* Effect.forkScoped(job).pipe(Scope.provide(scope)); yield* Scope.close(scope, Exit.void); }) }));',
      name: 'a method that forks in a scope it opens itself',
    },
    {
      code: 'const jobs = Layer.succeed(Jobs, Jobs.of({ start: (job, scope) => Effect.forkScoped(job).pipe(Scope.provide(scope)) }));',
      name: 'a method that forks in a scope its caller passes',
    },
    {
      code: 'const jobs = Layer.effect(Jobs, Effect.gen(function* () { const context = Context.pick(Queues)(yield* Effect.context()); return Jobs.of({ start: (job) => Effect.forkScoped(job).pipe(Effect.provideContext(context)) }); }));',
      name: 'a method that gives a service picked from the captured context, without its scope',
    },
    {
      code: 'const jobs = Layer.effect(Jobs, Effect.gen(function* () { const queue = yield* Queues; return Jobs.of({ start: (job) => Effect.forkScoped(job).pipe(Effect.provideService(Queues, queue)) }); }));',
      name: 'a method that gives another service of the layer',
    },
    {
      code: 'const jobs = Layer.effect(Jobs, Effect.sync(() => { const service = Jobs.of({ restart: (job) => service.start(job), start: (job) => Effect.forkScoped(job) }); return service; }));',
      name: 'a method that only another method calls',
    },
    {
      code: 'const watcher = Layer.effectDiscard(Effect.gen(function* () { const { onChange } = { onChange: (file) => Effect.forkScoped(build(file)) }; yield* onChange(first); }));',
      name: 'a gap on purpose: a function taken out of its object, which the rule does not follow',
    },
    {
      code: 'const jobs = Layer.effect(Jobs, Effect.gen(function* () { const layerScope = yield* Effect.scope; const lasting = Scope.provide(layerScope); return Jobs.of({ start: (job) => Effect.forkScoped(job).pipe(lasting) }); }));',
      name: 'a gap on purpose: the scope of the layer given by a step the method only names',
    },
    'const watched = Effect.gen(function* () { const fibers = yield* FiberSet.make(); return yield* FiberSet.run(fibers, watch); });',
    'const started = Effect.forkScoped(Effect.forever(tick)).pipe(Effect.asVoid);',
    'const log = Layer.effectDiscard(Effect.gen(function* () { yield* register(tool); }));',
    'const waiting = Effect.gen(function* () { const fiber = yield* Effect.forkScoped(wait); return yield* Fiber.join(fiber); });',
    'const bus = Layer.effect(Events, makeEventBus());',
    {
      code: 'const openConnection = Effect.fnUntraced(function* () { const socket = yield* open(url); yield* read(socket).pipe(Effect.forkScoped); return socket; }); const connection = Layer.effect(Connection, openConnection());',
      name: 'the reader of a resource, forked in the scope of the function that opens it',
    },
  ],
});
