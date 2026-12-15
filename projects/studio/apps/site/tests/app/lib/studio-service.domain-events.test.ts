import { assert, layer } from '@effect/vitest';
import { Array, Effect, PubSub } from 'effect';

import { GenerationEvents, type GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
import { applicationLayer } from '#tests/helpers/application-fixture.ts';
import { completed, prepared } from '#tests/helpers/application-scenarios.ts';
import { checkGeneration } from '#tests/helpers/generation-checks.ts';

/**
 * The tags of the events published since the subscription was taken.
 */
const publishedTags = Effect.fn('publishedTags')(function* (subscription: PubSub.Subscription<typeof GenerationEventSchema.Type>) {
  const events = yield* PubSub.takeUpTo(subscription, 10);

  return Array.map(events, (event) => {
    return event._tag;
  });
});

layer(applicationLayer, {
  buildPerTest: true,
})('Domain events of the use cases', (it) => {
  it.effect('announces a generation through submission, completion and deletion', () => {
    return Effect.gen(function* () {
      const generationEvents = yield* GenerationEvents;
      const subscription = yield* generationEvents.subscribe;
      const { app, ref } = yield* prepared;

      yield* app.generate(ref);
      yield* checkGeneration(app, ref);
      yield* app.deleteGeneration(ref);

      const tags = yield* publishedTags(subscription);
      assert.deepStrictEqual(tags, ['GenerationSubmitted', 'GenerationCompleted', 'GenerationDeleted']);
    });
  });

  it.effect('announces a favorite and its removal', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;
      const generationEvents = yield* GenerationEvents;
      const subscription = yield* generationEvents.subscribe;

      yield* app.favorite(ref);
      yield* app.unfavorite(ref);

      const tags = yield* publishedTags(subscription);
      assert.deepStrictEqual(tags, ['GenerationFavorited', 'GenerationUnfavorited']);
    });
  });
});
