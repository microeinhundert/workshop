import { noRedundantTestServices } from '#src/app/lint/no-redundant-test-services.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected test service reports.
 */
const SERVICE_ERROR = {
  messageId: 'redundantTestService',
};

/**
 * The diagnostic each rejected scope around a test body reports.
 */
const SCOPE_ERROR = {
  messageId: 'redundantTestScope',
};

/**
 * The diagnostic each rejected test host of a Scene or Story file reports.
 */
const HOST_ERROR = {
  messageId: 'redundantTestHost',
};

ruleTester.run('house/no-redundant-test-services', noRedundantTestServices, {
  invalid: [
    {
      code: "import { TestConsole as Console } from 'effect/testing'; const logged = bus.pipe(Layer.provideMerge(Console.layer));",
      errors: [SERVICE_ERROR],
      name: 'an aliased import of a subpath',
    },
    {
      code: 'const logged = bus.pipe(Layer.provideMerge(TestConsole.layer));',
      errors: [SERVICE_ERROR],
    },
    {
      code: 'const timed = service.pipe(Layer.provide(TestClock.layer()));',
      errors: [SERVICE_ERROR],
    },
    {
      code: "import { it, layer } from '@effect/vitest'; it.live('opens', () => { return Effect.gen(function* () { yield* open; }).pipe(Effect.scoped); });",
      errors: [SCOPE_ERROR],
    },
    {
      code: "import { it, layer } from '@effect/vitest'; it.effect('opens', () => Effect.scoped(Effect.gen(function* () { yield* open; })));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "import { it, layer } from '@effect/vitest'; layer(TestLayer)('reads', (nodeIt) => { nodeIt.effect('reads', function () { return pipe(read, Effect.scoped); }); });",
      errors: [SCOPE_ERROR],
    },
    {
      code: 'import { it, layer } from "@effect/vitest"; it.effect(`opens`, () => open.pipe(Effect.provide(TestLayer), Effect.scoped));',
      errors: [SCOPE_ERROR],
    },
    {
      code: "import { it, layer } from '@effect/vitest'; it.effect.skip('opens', () => open.pipe(Effect.scoped));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "import { it, layer } from '@effect/vitest'; it.live.only('opens', () => open.pipe(Effect.scoped));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "import { it, layer } from '@effect/vitest'; it.effect.fails('opens', () => open.pipe(Effect.scoped));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "import { it, layer } from '@effect/vitest'; it.effect.skipIf(isCi)('opens', () => open.pipe(Effect.scoped));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "import { it, layer } from '@effect/vitest'; it.live.runIf(isCi)('opens', () => Effect.scoped(open));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "import { it, layer } from '@effect/vitest'; it.effect.prop('opens', [Schema.String], ([name]) => open(name).pipe(Effect.scoped));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "import { it, layer } from '@effect/vitest'; it.effect.each(cases)('opens $name', ({ name }) => open(name).pipe(Effect.scoped));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "import { it, layer } from '@effect/vitest'; it.live.prop('opens', [Schema.String], ([name]) => open(name).pipe(Effect.scoped));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "import { it, layer } from '@effect/vitest'; it.layer(TestLayer)('files', (it) => { it.effect.prop('opens', [Schema.String], ([name]) => pipe(open(name), Effect.scoped)); });",
      errors: [SCOPE_ERROR],
    },
    {
      code: "import { it, layer } from '@effect/vitest'; layer(NodeServices.layer)('files', (nodeIt) => { nodeIt.effect.skip('opens', () => open.pipe(Effect.scoped)); });",
      errors: [SCOPE_ERROR],
    },
    {
      code: "import { it, layer } from '@effect/vitest'; it.layer(TestLayer)('files', (it) => { it.effect.each(cases)('opens', () => pipe(open, Effect.scoped)); });",
      errors: [SCOPE_ERROR],
    },
    {
      code: "import * as Vitest from '@effect/vitest'; Vitest.it.effect('opens', () => open.pipe(Effect.scoped));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "import { it as test } from '@effect/vitest'; test.live('opens', () => Effect.scoped(open));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "import { effect } from '@effect/vitest'; effect('opens', () => open.pipe(Effect.scoped));",
      errors: [SCOPE_ERROR],
      name: 'the top-level effect tester imported by name',
    },
    {
      code: "import { live as scoped } from '@effect/vitest'; scoped.skip('opens', () => Effect.scoped(open));",
      errors: [SCOPE_ERROR],
      name: 'a modifier of the top-level live tester imported under another name',
    },
    {
      code: "import * as Vitest from '@effect/vitest'; Vitest.effect('opens', () => open.pipe(Effect.scoped));",
      errors: [SCOPE_ERROR],
      name: 'the top-level effect tester read from a namespace import',
    },
    {
      code: "import * as Vitest from '@effect/vitest'; Vitest.live.prop('opens', [Schema.String], ([name]) => open(name).pipe(Effect.scoped));",
      errors: [SCOPE_ERROR],
      name: 'the prop of the top-level live tester read from a namespace import',
    },
    {
      code: "import { it } from '@effect/vitest'; it.effect('opens', () => open.pipe(Effect.scoped, Effect.asVoid));",
      errors: [SCOPE_ERROR],
      name: 'a scope followed by a step that discards the value',
    },
    {
      code: "import { it } from '@effect/vitest'; it.effect('opens', () => pipe(open, Effect.scoped, Effect.map(String.length), Effect.orDie));",
      errors: [SCOPE_ERROR],
      name: 'a scope followed by steps that reshape the value and the failure',
    },
    {
      code: "import { it } from '@effect/vitest'; it.effect('opens', () => { return open.pipe(Effect.scoped, Effect.withSpan('opens')); });",
      errors: [SCOPE_ERROR],
      name: 'a returned scope followed by a span',
    },
    {
      code: "import { it } from '@effect/vitest'; import { Function } from 'effect'; it.effect('opens', () => Function.pipe(body, Effect.scoped));",
      errors: [SCOPE_ERROR],
      name: 'a scope in a pipe called through the Function module',
    },
    {
      code: "import { it } from '@effect/vitest'; it.effect('opens', Effect.fn(function* () { yield* open; }, Effect.scoped));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "import { it } from '@effect/vitest'; it.effect('opens', Effect.fnUntraced(function* () { yield* open; }, Effect.scoped));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "import { it } from '@effect/vitest'; it.effect('opens', Effect.fnUntracedEager(function* () { yield* open; }, Effect.scoped));",
      errors: [SCOPE_ERROR],
      name: 'a scope piped after the generator of Effect.fnUntracedEager',
    },
    {
      code: "import { it } from '@effect/vitest'; it.effect('opens', Effect.fn('opens')(function* () { yield* open; }, Effect.scoped));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "import { it } from '@effect/vitest'; it.effect('opens', () => { if (ready) { return open.pipe(Effect.scoped); } return Effect.void; });",
      errors: [SCOPE_ERROR],
    },
    {
      code: "import { it } from '@effect/vitest'; it.effect('opens', () => { try { return Effect.scoped(open); } finally { done(); } });",
      errors: [SCOPE_ERROR],
    },
    {
      code: "import { layer } from '@effect/vitest'; layer(TestHost.layer())('scenes', (it) => { it.effect('opens', () => open); });",
      errors: [HOST_ERROR],
      filename: 'tests/ui/sheet.scene.test.ts',
    },
    {
      code: "import { it } from '@effect/vitest'; it.layer(TestHost.layer())('stories', (it) => { it.effect('opens', () => open); });",
      errors: [HOST_ERROR],
      filename: 'tests/ui/sheet.story.test.ts',
    },
    {
      code: "import { layer } from '@effect/vitest'; const HostLayer = TestHost.layer().pipe(Layer.provideMerge(Rpc.layer)); layer(HostLayer)('scenes', (it) => { it.effect('opens', () => open); });",
      errors: [HOST_ERROR],
      filename: 'tests/ui/sheet.scene.test.ts',
    },
    {
      code: "import { layer } from '@effect/vitest'; layer(TestHost.layer(), { excludeTestServices: false })('scenes', (it) => { it.effect('opens', () => open); });",
      errors: [HOST_ERROR],
      filename: 'tests/ui/sheet.scene.test.ts',
    },
    {
      code: "import { layer } from '@effect/vitest'; layer(Service.layer, { excludeTestServices: false })('plays', (it) => { it.effect('ticks', () => Effect.provide(tick, TestClock.layer())); });",
      errors: [SERVICE_ERROR],
    },
    {
      code: "import { layer } from '@effect/vitest'; layer(Service.layer)('plays', (it) => { it.live('ticks', () => Effect.provide(tick, TestClock.layer())); });",
      errors: [SERVICE_ERROR],
    },
    {
      code: "import { it } from '@effect/vitest'; it.effect('ticks', () => Effect.provide(tick, TestClock.layer()));",
      errors: [SERVICE_ERROR],
    },
    {
      code: "import { effect } from '@effect/vitest'; effect('ticks', () => Effect.provide(tick, TestClock.layer()));",
      errors: [SERVICE_ERROR],
      name: 'a test clock provided in a test of the top-level effect tester',
    },
  ],
  valid: [
    "import { it } from '@effect/vitest'; it.live('ticks', () => Effect.provide(tick, TestClock.layer()));",
    "import { live } from '@effect/vitest'; live('ticks', () => Effect.provide(tick, TestClock.layer()));",
    "import * as Vitest from '@effect/vitest'; Vitest.live.skip('logs', () => Effect.provide(log, TestConsole.layer));",
    "import * as Vitest from '@effect/vitest'; Vitest.it.live('ticks', () => Effect.provide(tick, TestClock.layer()));",
    "import { it } from '@effect/vitest'; it.live.skip('logs', () => Effect.provide(log, TestConsole.layer));",
    "import { it } from '@effect/vitest'; it.live.each(cases)('ticks', () => Effect.provide(tick, TestClock.layer()));",
    "import { it } from '@effect/vitest'; it.live.prop('ticks', [Schema.String], () => Effect.provide(tick, TestClock.layer()));",
    "import { layer } from '@effect/vitest'; layer(Service.layer, { excludeTestServices: true })('plays', (it) => { it.live('ticks', () => Effect.provide(tick, TestClock.layer())); });",
    {
      code: "import { layer } from '@effect/vitest'; const HostLayer = Database.layer; layer(HostLayer)('scenes', (it) => { it.effect('opens', () => open); });",
      filename: 'tests/ui/sheet.scene.test.ts',
    },
    {
      code: "import { layer } from '@effect/vitest'; import { HostLayer } from './host.ts'; layer(HostLayer)('scenes', (it) => { it.effect('opens', () => open); });",
      filename: 'tests/ui/sheet.scene.test.ts',
    },
    {
      code: "import { layer } from '@effect/vitest'; layer(Service.layer, { excludeTestServices: true })('plays', (it) => { it.effect('ticks', () => Effect.provide(tick, TestClock.layer())); });",
    },
    {
      code: "import { layer } from '@effect/vitest'; layer(Service.pipe(Layer.provide(TestConsole.layer)), { excludeTestServices: true })('plays', (it) => { it.effect('logs', () => log); });",
    },
    'const lines = TestConsole.logLines;',
    'const adjusted = TestClock.adjust(Duration.seconds(1));',
    'const host = TestHost.layer();',
    "import { it, layer } from '@effect/vitest'; it.live('opens', () => { return Effect.gen(function* () { yield* open; }); });",
    "import { it, layer } from '@effect/vitest'; it.effect('follows', () => { return Effect.gen(function* () { yield* Effect.scoped(follow); assert.isTrue(done); }); });",
    "import { it, layer } from '@effect/vitest'; it('renders', () => { return render.pipe(Effect.scoped, Effect.runPromise); });",
    'const listed = Effect.fn(function* () { return yield* list; }, Effect.scoped);',
    "import { it, layer } from '@effect/vitest'; it.effect('releases', () => body.pipe(Effect.scoped, Effect.andThen(assertReleased)));",
    "import { it, layer } from '@effect/vitest'; it.prop('opens', [Schema.String], ([name]) => open(name).pipe(Effect.scoped));",
    "import { it, layer } from '@effect/vitest'; it.effect.prop('opens', [Schema.String]);",
    // `Effect.provide(layer)` builds the layer in a scope of its own that closes when the provided effect ends, so the
    // inner `Effect.scoped` runs the body's finalizers before the layer's: without it the order would reverse.
    "import { it, layer } from '@effect/vitest'; it.effect('opens', () => open.pipe(Effect.scoped, Effect.provide(TestLayer), Effect.provide(Logger.layer)));",
    "import { it, layer } from '@effect/vitest'; it.effect('releases', () => pipe(body, Effect.scoped, Effect.andThen(assertReleased), Effect.provide(TestLayer)));",
    "import { it, layer } from '@effect/vitest'; it.effect.each(cases)('releases', () => body.pipe(Effect.scoped, Effect.andThen(assertReleased)));",
    "import { it, layer } from '@effect/vitest'; it.skip('opens', () => open.pipe(Effect.scoped, Effect.runPromise));",
    "import { it } from '@effect/vitest'; const pipe = (value, ...steps) => value; it.effect('opens', () => pipe(open, Effect.scoped));",
    "import { it } from '@effect/vitest'; it.effect('opens', () => open.pipe(Effect.scoped, Effect.asVoid, Effect.andThen(assertReleased)));",
    "import { it } from '@effect/vitest'; it.effect('opens', () => open.pipe(Effect.scoped, Effect.map(check), Effect.provide(TestLayer)));",
    "foo.live('opens', () => open.pipe(Effect.scoped));",
    "import { it } from 'vitest'; it.effect('opens', () => open.pipe(Effect.scoped));",
    "import { effect } from './testers.ts'; effect('opens', () => open.pipe(Effect.scoped));",
    "import { effect } from '@effect/vitest'; effect.prop('opens', [Schema.String]);",
    "import { it } from '@effect/vitest'; it.effect('opens', () => { const run = () => { return open.pipe(Effect.scoped); }; return run(); });",
    "import { it } from '@effect/vitest'; it.effect('opens', Effect.fn(function* () { yield* open; }));",
    {
      code: "import { layer } from '@effect/vitest'; layer(TestHost.layer())('plays', (it) => { it.effect('opens', () => open); });",
      filename: 'tests/ui/sheet.play.test.ts',
    },
    {
      code: "import { layer } from '@effect/vitest'; layer(Database.layer)('scenes', (it) => { it.effect('opens', () => open); });",
      filename: 'tests/ui/sheet.scene.test.ts',
    },
  ],
});
