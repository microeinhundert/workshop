import { layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Effect, Layer, Logger, Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { GenerationEvents, GenerationEventSchema } from '@/features/generations/model/generation-events';
import { loggedDomainEvents } from '@/shared/lib/domain-event-bus';
import { GenerationRefSchema, IdentifierSchema } from '@/shared/model/identifiers';

/**
 * The logging subscriber on its bus, logging message and annotations to the test console.
 */
const loggedBus = loggedDomainEvents(GenerationEvents, GenerationEventSchema).pipe(
  Layer.provide(
    Logger.layer([
      Logger.withConsoleLog(
        Logger.map(Logger.formatStructured, ({ annotations, message }) => {
          return { annotations, message };
        }),
      ),
    ]),
  ),
  Layer.provideMerge(TestConsole.layer),
);

layer(loggedBus)('Domain event log', (it) => {
  it.effect('logs each published event with its encoded fields', () => {
    return Effect.gen(function* () {
      const events = yield* GenerationEvents;
      const ref = GenerationRefSchema.make({ draftId: IdentifierSchema.make('draft'), requestId: IdentifierSchema.make('request') });
      const event = GenerationEventSchema.cases.GenerationCompleted.make({ ref });
      yield* events.publish(event);
      yield* Effect.yieldNow;
      const lines = yield* TestConsole.logLines;
      const fields = yield* Schema.encodeEffect(GenerationEventSchema)(event);
      deepStrictEqual(lines, [{ annotations: fields, message: 'GenerationCompleted' }]);
    });
  });
});
