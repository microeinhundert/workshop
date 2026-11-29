import { noForkInLayer } from '#src/app/lint/no-fork-in-layer.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'forkInLayer',
};

ruleTester.run('studio/no-fork-in-layer', noForkInLayer, {
  invalid: [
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
      code: 'const poller = Layer.effect(Poller, Effect.gen(function* () { const fiber = yield* Effect.forkDetach(poll); return { fiber }; }));',
      errors: [ERROR],
    },
    {
      code: 'const started = Layer.effectDiscard(Effect.forkChild(Effect.forever(tick)));',
      errors: [ERROR],
    },
  ],
  valid: [
    'const log = Layer.effectDiscard(Effect.gen(function* () { yield* register(tool); }));',
    'const waiting = Effect.gen(function* () { const fiber = yield* Effect.forkScoped(wait); return yield* Fiber.join(fiber); });',
    'const bus = Layer.effect(Events, makeEventBus());',
  ],
});
