import { ruleTester } from '#src/rule-tester.ts';
import { noRedundantTestServices } from '#src/rules/no-redundant-test-services.ts';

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

ruleTester.run('studio/no-redundant-test-services', noRedundantTestServices, {
  invalid: [
    {
      code: 'const logged = bus.pipe(Layer.provideMerge(TestConsole.layer));',
      errors: [SERVICE_ERROR],
    },
    {
      code: 'const timed = service.pipe(Layer.provide(TestClock.layer()));',
      errors: [SERVICE_ERROR],
    },
    {
      code: "it.live('opens', () => { return Effect.gen(function* () { yield* open; }).pipe(Effect.scoped); });",
      errors: [SCOPE_ERROR],
    },
    {
      code: "it.effect('opens', () => Effect.scoped(Effect.gen(function* () { yield* open; })));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "nodeIt.effect('reads', function () { return pipe(read, Effect.scoped); });",
      errors: [SCOPE_ERROR],
    },
    {
      code: 'it.effect(`opens`, () => open.pipe(Effect.provide(TestLayer), Effect.scoped));',
      errors: [SCOPE_ERROR],
    },
    {
      code: "it.effect.skip('opens', () => open.pipe(Effect.scoped));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "it.live.only('opens', () => open.pipe(Effect.scoped));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "it.effect.fails('opens', () => open.pipe(Effect.scoped));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "it.effect.skipIf(isCi)('opens', () => open.pipe(Effect.scoped));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "it.live.runIf(isCi)('opens', () => Effect.scoped(open));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "it.effect.prop('opens', [Schema.String], ([name]) => open(name).pipe(Effect.scoped));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "it.effect.each(cases)('opens $name', ({ name }) => open(name).pipe(Effect.scoped));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "it.live.prop('opens', [Schema.String], ([name]) => open(name).pipe(Effect.scoped));",
      errors: [SCOPE_ERROR],
    },
    {
      code: "it.layer(TestLayer)('files', (it) => { it.effect.prop('opens', [Schema.String], ([name]) => pipe(open(name), Effect.scoped)); });",
      errors: [SCOPE_ERROR],
    },
    {
      code: "layer(NodeServices.layer)('files', (nodeIt) => { nodeIt.effect.skip('opens', () => open.pipe(Effect.scoped)); });",
      errors: [SCOPE_ERROR],
    },
    {
      code: "it.layer(TestLayer)('files', (it) => { it.effect.each(cases)('opens', () => pipe(open, Effect.scoped)); });",
      errors: [SCOPE_ERROR],
    },
  ],
  valid: [
    'const lines = TestConsole.logLines;',
    'const adjusted = TestClock.adjust(Duration.seconds(1));',
    'const registry = AtomRegistry.layer;',
    "it.live('opens', () => { return Effect.gen(function* () { yield* open; }); });",
    "it.effect('follows', () => { return Effect.gen(function* () { yield* Effect.scoped(follow); assert.isTrue(done); }); });",
    "it('renders', () => { return render.pipe(Effect.scoped, Effect.runPromise); });",
    'const listed = Effect.fn(function* () { return yield* list; }, Effect.scoped);',
    "it.effect('releases', () => body.pipe(Effect.scoped, Effect.andThen(assertReleased)));",
    "it.prop('opens', [Schema.String], ([name]) => open(name).pipe(Effect.scoped));",
    "it.effect.prop('opens', [Schema.String]);",
    // `Effect.provide(layer)` builds the layer in a scope of its own that closes when the provided effect ends, so the
    // inner `Effect.scoped` runs the body's finalizers before the layer's: without it the order would reverse.
    "it.effect('opens', () => open.pipe(Effect.scoped, Effect.provide(TestLayer), Effect.provide(Logger.layer)));",
    "it.effect('releases', () => pipe(body, Effect.scoped, Effect.andThen(assertReleased), Effect.provide(TestLayer)));",
    "it.effect.each(cases)('releases', () => body.pipe(Effect.scoped, Effect.andThen(assertReleased)));",
    "it.skip('opens', () => open.pipe(Effect.scoped, Effect.runPromise));",
  ],
});
