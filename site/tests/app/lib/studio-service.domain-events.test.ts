import { layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Array, Effect, PubSub } from 'effect';

import { applicationLayer } from '#tests/helpers/application-fixture.ts';
import { prepared } from '#tests/helpers/application-scenarios.ts';
import { GenerationEvents, type GenerationEventSchema } from '@/features/generations/model/generation-events';

/**
 * The tags of the events published since the subscription was taken.
 */
const publishedTags = Effect.fn('publishedTags')(function* (subscription: PubSub.Subscription<typeof GenerationEventSchema.Type>) {
  const events = yield* PubSub.takeAll(subscription);

  return Array.map(events, (event) => {
    return event._tag;
  });
});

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
