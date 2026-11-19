import { layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Array, Effect, Layer, Logger, PubSub, Schema } from 'effect';
import { TestConsole } from 'effect/testing';
import { expect, vi } from 'vite-plus/test';

import { applicationLayer, prepared } from '#tests/helpers/application.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { encodeJson } from '#tests/helpers/wire.ts';
import { GenerationEvents, GenerationEventSchema } from '@/features/generations/model/generation-events';
import { loggedDomainEvents } from '@/shared/lib/domain-event-bus';
import { GenerationRef, IdentifierSchema } from '@/shared/model/identity';

/**
 * The tags of the events published since the subscription was taken.
 */
const publishedTags = Effect.fn('publishedTags')(function* (subscription: PubSub.Subscription<typeof GenerationEventSchema.Type>) {
  const events = yield* PubSub.takeAll(subscription);

  return Array.map(events, (event) => {
    return event._tag;
  });
});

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

layer(applicationLayer, { buildPerTest: true })('Domain events of the use cases', (it) => {
  it.effect('announces a generation through submission, completion and deletion', () => {
    return Effect.gen(function* () {
      const events = yield* GenerationEvents;
      const subscription = yield* events.subscribe;
      const { app, ref } = yield* prepared;
      yield* app.generate(ref);
      yield* app.poll(ref);
      yield* app.deleteGeneration(ref);
      const tags = yield* publishedTags(subscription);
      deepStrictEqual(tags, ['GenerationSubmitted', 'GenerationCompleted', 'GenerationDeleted']);
    });
  });
});

layer(loggedBus)('Domain event log', (it) => {
  it.effect('logs each published event with its encoded fields', () => {
    return Effect.gen(function* () {
      const events = yield* GenerationEvents;
      const ref = GenerationRef.make({ draftId: IdentifierSchema.make('draft'), requestId: IdentifierSchema.make('request') });
      const event = GenerationEventSchema.cases.GenerationCompleted.make({ ref });
      yield* events.publish(event);
      yield* Effect.yieldNow;
      const lines = yield* TestConsole.logLines;
      const fields = yield* Schema.encodeEffect(GenerationEventSchema)(event);
      deepStrictEqual(lines, [{ annotations: fields, message: 'GenerationCompleted' }]);
    });
  });
});

layer(Layer.empty)('Domain event log of the Worker', (it) => {
  it.effect('logs a connection change while answering the request', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.request('/actions/connection', { body: new URLSearchParams({ key: 'mock-valid-key' }) });
      const logged = yield* encodeJson(vi.spyOn(console, 'info').mock.calls);
      expect(logged).toContain('ConnectionChanged');
    });
  });
});
