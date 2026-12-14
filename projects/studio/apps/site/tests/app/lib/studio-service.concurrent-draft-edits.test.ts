import { assert, layer } from '@effect/vitest';
import { assertNone } from '@effect/vitest/utils';
import { Array, DateTime, Duration, Effect, Number, Option, Ref } from 'effect';
import { TestClock } from 'effect/testing';

import type { Studio } from '#src/app/lib/studio-service.ts';
import { type CompositionRepository, Compositions } from '#src/features/drafts/model/composition-repository.ts';
import { Images, type ImageStore } from '#src/features/drafts/model/image-store.ts';
import { ReferenceKeySchema } from '#src/features/drafts/model/reference-images.ts';
import type { DraftId, ImageId } from '#src/shared/model/identifiers.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';
import { ApplicationFixture, applicationLayer, detached } from '#tests/helpers/application-fixture.ts';
import { prepared } from '#tests/helpers/application-scenarios.ts';
import { CAPTION } from '#tests/helpers/draft-inputs.ts';

/**
 * A prompt saved while the image is still being attached.
 */
const LATE_PROMPT = `${CAPTION} Late evening light.`;

/**
 * An image store that runs another request just before it stores the attached image, which falls between the
 * attachment's read of the draft and its write.
 */
const meanwhile = <Requirements>(images: ImageStore, other: Effect.Effect<unknown, StudioFailure, Requirements>) => {
  return Effect.map(Effect.context<Requirements>(), (context) => {
    return Images.of({
      ...images,
      put: (id, image) => {
        return other.pipe(Effect.provideContext(context), Effect.andThen(images.put(id, image)));
      },
    });
  });
};

/**
 * A draft repository that runs another request before it changes a draft, which falls between an attachment's first
 * read of the draft and the read its change starts from.
 */
const changingAfter = <Requirements>(compositions: CompositionRepository, other: Effect.Effect<unknown, StudioFailure, Requirements>) => {
  return Effect.map(Effect.context<Requirements>(), (context) => {
    return Compositions.of({
      add: (value) => {
        return compositions.add(value);
      },
      change: (id, change) => {
        return other.pipe(Effect.provideContext(context), Effect.andThen(compositions.change(id, change)));
      },
      discard: (id, check) => {
        return compositions.discard(id, check);
      },
      get: (id) => {
        return compositions.get(id);
      },
      has: (id) => {
        return compositions.has(id);
      },
      list: compositions.list,
    });
  });
};

/**
 * Attaches an optional reference under a key to a draft.
 */
const attachment = (draftId: DraftId, key: string): Parameters<Studio['attachImage']>[0] => {
  return {
    draftId,
    file: {},
    purpose: key,
    referenceKey: ReferenceKeySchema.make(key),
    role: 'reference',
  };
};

layer(applicationLayer, {
  buildPerTest: true,
})('Editing a draft concurrently', (it) => {
  it.effect('refuses a prepared submission when the caption changes before the draft claim', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* prepared;
      const { ports } = yield* ApplicationFixture;

      const update = yield* detached((studio) => {
        return studio.update({
          draftId: draft.id,
          prompt: LATE_PROMPT,
        });
      });

      const compositions = yield* changingAfter(ports.compositions, update);
      const failure = yield* app.generate(ref).pipe(Effect.provideService(Compositions, compositions), Effect.flip);

      assert.strictEqual(failure._tag, 'ValidationError');

      const saved = yield* app.read({
        draftId: draft.id,
      });

      assert.isUndefined(saved.lastJob);
    });
  });

  it.effect('keeps the claim of a generation submitted while an image is attached', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* prepared;
      const { ports } = yield* ApplicationFixture;

      const generate = yield* detached((studio) => {
        return studio.generate(ref);
      });

      const images = yield* meanwhile(ports.images, generate);

      yield* app
        .attachImage({
          draftId: draft.id,
          file: {},
          purpose: 'outfit',
          referenceKey: ReferenceKeySchema.make('outfit_1'),
          role: 'reference',
        })
        .pipe(Effect.provideService(Images, images));

      const saved = yield* app.read({
        draftId: draft.id,
      });

      assert.strictEqual(saved.lastJob, ref.requestId);
      assert.lengthOf(saved.references, 1);
    });
  });

  it.effect('keeps a prompt saved while an image is attached', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* prepared;
      const { ports } = yield* ApplicationFixture;

      const update = yield* detached((studio) => {
        return studio.update({
          draftId: draft.id,
          prompt: LATE_PROMPT,
        });
      });

      const images = yield* meanwhile(ports.images, update);

      yield* app
        .attachImage({
          draftId: draft.id,
          file: {},
          purpose: 'outfit',
          referenceKey: ReferenceKeySchema.make('outfit_1'),
          role: 'reference',
        })
        .pipe(Effect.provideService(Images, images));

      const saved = yield* app.read({
        draftId: draft.id,
      });

      assert.strictEqual(saved.prompt, LATE_PROMPT);
      assert.lengthOf(saved.references, 1);
    });
  });

  it.effect('stores no image for an upload the draft has no room for by the time it is placed', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* prepared;
      const { ports } = yield* ApplicationFixture;
      const stored = yield* Ref.make(0);

      yield* Effect.forEach(
        Array.range(1, 7),
        (index) => {
          return app.attachImage(attachment(draft.id, `outfit_${index}`));
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      const last = yield* detached((studio) => {
        return studio.attachImage(attachment(draft.id, 'outfit_8'));
      });

      const compositions = yield* changingAfter(ports.compositions, last);

      const counted = Images.of({
        ...ports.images,
        put: (id, image) => {
          return Effect.andThen(Ref.update(stored, Number.increment), ports.images.put(id, image));
        },
      });

      const failure = yield* app.attachImage(attachment(draft.id, 'outfit_9')).pipe(Effect.provideService(Compositions, compositions), Effect.provideService(Images, counted), Effect.flip);

      const puts = yield* Ref.get(stored);

      assert.strictEqual(failure._tag, 'ValidationError');
      assert.strictEqual(puts, 0);
    });
  });

  it.effect('removes the stored image of an upload that lost its room to an attachment written meanwhile', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* prepared;
      const { ports } = yield* ApplicationFixture;
      const stored = yield* Ref.make(Option.none<ImageId>());

      yield* Effect.forEach(
        Array.range(1, 7),
        (index) => {
          return app.attachImage(attachment(draft.id, `outfit_${index}`));
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      const last = yield* detached((studio) => {
        return studio.attachImage(attachment(draft.id, 'outfit_8'));
      });

      const recorded = Images.of({
        ...ports.images,
        put: (id, image) => {
          return Effect.andThen(Ref.set(stored, Option.some(id)), ports.images.put(id, image));
        },
      });

      const images = yield* meanwhile(recorded, last);
      const failure = yield* app.attachImage(attachment(draft.id, 'outfit_9')).pipe(Effect.provideService(Images, images), Effect.flip);

      const imageId = yield* Effect.flatMap(Ref.get(stored), Effect.fromOption);
      const kept = yield* ports.images.get(imageId);

      assert.strictEqual(failure._tag, 'ValidationError');
      assertNone(kept);
    });
  });

  it.effect('stamps a draft with the time of the write that stored it', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* prepared;
      const { ports } = yield* ApplicationFixture;

      const update = yield* detached((studio) => {
        return studio.update({
          draftId: draft.id,
          prompt: LATE_PROMPT,
        });
      });

      const images = yield* meanwhile(ports.images, Effect.andThen(TestClock.adjust(Duration.minutes(1)), update));
      yield* app.attachImage(attachment(draft.id, 'outfit_1')).pipe(Effect.provideService(Images, images));

      const saved = yield* Effect.flatMap(ports.compositions.get(draft.id), Effect.fromOption);
      const now = yield* DateTime.now;

      assert.deepStrictEqual(saved.updated, now);
    });
  });
});
