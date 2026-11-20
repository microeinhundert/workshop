import { assert, layer } from '@effect/vitest';
import { Effect, Layer, Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { structuredLogs } from '#tests/helpers/structured-logs.ts';
import { GenerationEvents, GenerationEventSchema } from '@/features/generations/model/generation-events';
import { loggedDomainEvents } from '@/shared/lib/domain-event-bus';
import { GenerationRefSchema, IdentifierSchema } from '@/shared/model/identifiers';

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
