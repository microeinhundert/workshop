import type { Subscription } from '@effect/ui';
import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, pipe, Stream, String } from 'effect';

import { imageKey } from '#src/features/results/model/viewer-image.ts';
import { keyAt } from '#src/features/results/model/viewer-place.ts';
import { replacedImage } from '#src/features/results/ui/replaced-image/replaced-image.ts';
import type { ImageKey } from '#src/shared/model/image-key.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';
import { cardImage } from '#tests/helpers/card-image.ts';

/**
 * The viewer images of cards with the given request IDs, in order.
 */
const images = (...requestIds: readonly string[]) => {
  return Array.map(requestIds, (requestId) => {
    return cardImage(imageCard(requestId));
  });
};

/**
 * The key of the card with the given request ID.
 */
const keyOf = (requestId: string) => {
  return imageKey(cardImage(imageCard(requestId)));
};

/**
 * The subscription for a viewer that showed `index` of `opened`, once the settled images are `current`; its message
 * is the image it names.
 */
const replacedAfter = (opened: readonly string[], index: number, current: readonly string[]) => {
  return replacedImage(
    {
      index: Option.some(index),
      key: keyAt(images(...opened), index),
    },
    images(...current),
    (image: ImageKey | undefined) => {
      return image;
    },
  );
};

/**
 * The messages the subscription sends, failing when there is none.
 */
const messagesOf = Effect.fnUntraced(function* (subscription: Option.Option<Subscription.Subscription<ImageKey | undefined>>) {
  const { stream } = yield* Effect.fromOption(subscription);

  return yield* Stream.runCollect(stream);
});

describe('Replaced image', () => {
  it.effect('names the neighbour that took the place of the image the address names once it left', () => {
    return Effect.gen(function* () {
      const subscription = replacedAfter(['a', 'b', 'c'], 1, ['a', 'c']);
      const messages = yield* messagesOf(subscription);

      assert.deepStrictEqual(messages, [keyOf('c')]);
    });
  });

  it.effect('names no image once every image left', () => {
    return Effect.gen(function* () {
      const subscription = replacedAfter(['a'], 0, []);
      const messages = yield* messagesOf(subscription);

      assert.deepStrictEqual(messages, [undefined]);
    });
  });

  it('keys the subscription on the image the address names and the one that follows it', () => {
    const subscription = replacedAfter(['a', 'b'], 1, ['a']);

    assert.deepStrictEqual(
      Option.map(subscription, ({ key, name }) => {
        return [name, pipe(key, String.includes(keyOf('b'))), pipe(key, String.includes(keyOf('a')))];
      }),
      Option.some(['replaced-image', true, true]),
    );
  });

  it('runs nothing while the images hold the image the address names, wherever it moved', () => {
    assert.isTrue(Option.isNone(replacedAfter(['a', 'b'], 1, ['new', 'a', 'b'])));
  });

  it('runs nothing while the address names no image', () => {
    const subscription = replacedImage(
      {
        index: Option.none(),
        key: Option.none(),
      },
      images('a'),
      (image: ImageKey | undefined) => {
        return image;
      },
    );

    assert.isTrue(Option.isNone(subscription));
  });
});
