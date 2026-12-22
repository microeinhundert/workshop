import { requirePubsubShutdown } from '#src/app/lint/require-pubsub-shutdown.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'neverShutDown',
};

ruleTester.run('house/require-pubsub-shutdown', requirePubsubShutdown, {
  invalid: [
    {
      code: "import { Effect, Layer, PubSub } from 'effect'; const layer = Layer.effect(Events, Effect.gen(function* () { const events = yield* PubSub.unbounded(); return Events.of({ events }); }));",
      errors: [
        {
          message:
            'Nothing here shuts this `PubSub` down, so a stream that reads it neither ends nor fails when its scope closes, and its consumer hangs. Make it with its release, `yield* Effect.acquireRelease(PubSub.unbounded<Message>(), PubSub.shutdown)`, or register `Effect.addFinalizer(() => PubSub.shutdown(messages))` where the order of the finalizers matters.',
        },
      ],
      name: 'a PubSub made in the body of a layer',
    },
    {
      code: "import { Effect as Fx, PubSub as P } from 'effect'; const openConnection = Fx.fnUntraced(function* () { const pushed = yield* P.sliding(16); return { pushed }; });",
      errors: [ERROR],
      name: 'a PubSub made by the function a layer calls, under aliased imports',
    },
    {
      code: "import { Effect, PubSub } from 'effect'; const make = Effect.map(PubSub.bounded({ capacity: 8 }), toEvents);",
      errors: [ERROR],
      name: 'a bounded PubSub handed to a combinator',
    },
    {
      code: "import { Effect, PubSub } from 'effect'; const first = Effect.gen(function* () { return yield* PubSub.dropping(8); }); const second = Effect.acquireRelease(PubSub.unbounded(), PubSub.shutdown);",
      errors: [ERROR],
      name: 'a PubSub beside another definition that shuts its own down',
    },
  ],
  valid: [
    {
      code: "import { Effect, PubSub } from 'effect'; const make = Effect.gen(function* () { const events = yield* Effect.acquireRelease(PubSub.unbounded(), PubSub.shutdown); return { events }; });",
      name: 'a PubSub acquired with its release',
    },
    {
      code: "import { Effect, PubSub } from 'effect'; const make = Effect.gen(function* () { const connection = { pushed: yield* PubSub.unbounded() }; yield* Effect.addFinalizer(() => { return PubSub.shutdown(connection.pushed); }); return connection; });",
      name: 'a finalizer registered in the same definition',
    },
    {
      code: "import { PubSub } from './pub-sub.ts'; const events = PubSub.unbounded();",
      name: 'a PubSub of another module',
    },
    {
      code: "import { Effect, Queue } from 'effect'; const make = Effect.gen(function* () { return yield* Queue.unbounded(); });",
      name: 'a queue',
    },
  ],
});
