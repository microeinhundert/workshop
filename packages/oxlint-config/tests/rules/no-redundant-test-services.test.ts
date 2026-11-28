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
      code: 'it.scoped(`opens`, () => open.pipe(Effect.provide(TestLayer), Effect.scoped));',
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
  ],
});
