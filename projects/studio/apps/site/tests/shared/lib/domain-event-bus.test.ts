import { assert, layer } from '@effect/vitest';
import { structuredLogs } from '@microeinhundert/test-kit/features/logs/lib/structured-logs.ts';
import { Context, Effect, Layer, Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { loggedDomainEvents } from '#src/shared/lib/domain-event-bus.ts';
import type { EventBus } from '#src/shared/model/domain-events.ts';
import { DraftIdSchema, GenerationRefSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * The events of a slice under test: a generation completed or was deleted.
 */
const SliceEventSchema = Schema.TaggedUnion({
  GenerationCompleted: {
    ref: GenerationRefSchema,
  },
  GenerationDeleted: {
    ref: GenerationRefSchema,
  },
});

/**
 * The bus the slice under test publishes its events on.
 */
class SliceEvents extends Context.Service<SliceEvents, EventBus<typeof SliceEventSchema.Type>>()('@microeinhundert/studio-site/tests/shared/lib/domain-event-bus.test/SliceEvents') {}

/**
 * The logging bus, with message and annotations of every log line written to the test console.
 */
const loggedBus = loggedDomainEvents(SliceEvents, SliceEventSchema).pipe(Layer.provideMerge(structuredLogs));

// A test console per case, so each reads only what its own run printed.
layer(loggedBus, {
  buildPerTest: true,
})('Domain event log', (it) => {
  it.effect('logs each published event under one event name, annotated with its encoded fields and tag', () => {
    return Effect.gen(function* () {
      const sliceEvents = yield* SliceEvents;

      const ref = GenerationRefSchema.make({
        draftId: DraftIdSchema.make('draft'),
        requestId: RequestIdSchema.make('request'),
      });

      const event = SliceEventSchema.cases.GenerationCompleted.make({
        ref,
      });

      yield* sliceEvents.publish(event);

      const lines = yield* TestConsole.logLines;
      const fields = yield* Schema.encodeEffect(SliceEventSchema)(event);
      assert.deepStrictEqual(lines, [
        {
          annotations: fields,
          message: 'domain_event_published',
        },
      ]);
    });
  });
});
