import { assert, layer } from '@effect/vitest';
import { Effect, Layer, Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { GenerationEvents, GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
import { loggedDomainEvents } from '#src/shared/lib/domain-event-bus.ts';
import { GenerationRefSchema, IdentifierSchema } from '#src/shared/model/identifiers.ts';
import { structuredLogs } from '#tests/helpers/structured-logs.ts';

/**
 * The logging bus, with message and annotations of every log line written to the test console.
 */
const loggedBus = loggedDomainEvents(GenerationEvents, GenerationEventSchema).pipe(Layer.provideMerge(structuredLogs));

layer(loggedBus)('Domain event log', (it) => {
  it.effect('logs each published event with its encoded fields', () => {
    return Effect.gen(function* () {
      const events = yield* GenerationEvents;
      const ref = GenerationRefSchema.make({ draftId: IdentifierSchema.make('draft'), requestId: IdentifierSchema.make('request') });
      const event = GenerationEventSchema.cases.GenerationCompleted.make({ ref });

      yield* events.publish(event);

      const lines = yield* TestConsole.logLines;
      const fields = yield* Schema.encodeEffect(GenerationEventSchema)(event);
      assert.deepStrictEqual(lines, [{ annotations: fields, message: 'GenerationCompleted' }]);
    });
  });
});
