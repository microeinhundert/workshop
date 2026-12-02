import { assert, describe, it } from '@effect/vitest';
import { Array, Equal, pipe, Predicate, Result, Schema, String } from 'effect';

import { referenceImagesOf, ReferenceKeySchema } from '#src/features/drafts/model/reference-images.ts';
import { ImageIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * Numbers of optional references a draft may carry next to the scene and person.
 */
const OptionalCount = Schema.Int.check(
  Schema.isBetween({
    maximum: 8,
    minimum: 0,
  }),
);

/**
 * Zero-based image positions a tag may cite, inside and beyond the numbered images.
 */
const CitedPosition = Schema.Int.check(
  Schema.isBetween({
    maximum: 20,
    minimum: 0,
  }),
);

/**
 * Short lowercase keys that match the reference key pattern, reserved or not.
 */
const ReferenceKeyCandidate = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_-]{0,39}$/u));

/**
 * Purposes within the length limit, blank or not.
 */
const BoundedPurpose = Schema.String.check(Schema.isMaxLength(500));

/**
 * The images of a draft without optional references, which has room for a new one.
 */
const WITHOUT_REFERENCES = referenceImagesOf({
  references: [],
});

/**
 * Whether text decodes as a reference key.
 */
const isReferenceKey = Schema.is(ReferenceKeySchema);

/**
 * Validates a new optional reference with the given purpose under a valid key.
 */
const requireNewReferencePurpose = (purpose: string) => {
  return WITHOUT_REFERENCES.requireNewReference(ReferenceKeySchema.make('outfit'), purpose);
};

/**
 * Whether a key names a slot that is not an optional reference: a primary image or a generated image tag.
 */
const isReservedKey: Predicate.Predicate<string> = pipe(Equal.equals('scene'), Predicate.or(Equal.equals('person')), Predicate.or(String.startsWith('ref_image_')));

/**
 * The zero-based positions of the given number of optional references; `Array.makeBy` would round zero up to one.
 */
const positionsOf = (optionalCount: number) => {
  return Array.take(Array.range(0, 7), optionalCount);
};

/**
 * Metadata of a stored image.
 */
const image = (id: string) => {
  return {
    id: ImageIdSchema.make(id),
    mime: 'image/png',
  };
};

/**
 * A complete reference collection with the given number of optional references.
 */
const collectionWith = (optionalCount: number) => {
  const references = Array.map(positionsOf(optionalCount), (position) => {
    return {
      ...image(`reference-${position}`),
      key: ReferenceKeySchema.make(`key-${position}`),
      purpose: `purpose ${position}`,
    };
  });

  return referenceImagesOf({
    person: image('person'),
    references,
    scene: image('scene'),
  });
};

describe('Reference images', () => {
  it.prop(
    'numbers the scene, the person and every optional reference consecutively',
    {
      optionalCount: OptionalCount,
    },
    ({ optionalCount }) => {
      const collection = collectionWith(optionalCount);

      const numbering = Array.map(collection.mapping(), ({ imageNumber, role, tag }) => {
        return [role, tag, imageNumber];
      });

      const optional = Array.map(positionsOf(optionalCount), (position) => {
        return [`ref_image_${position + 2}`, `ref_image_${position + 2}`, position + 3];
      });

      assert.deepStrictEqual(numbering, [['scene', 'ref_image_0', 1], ['person', 'ref_image_1', 2], ...optional]);
    },
  );

  it('keeps the person as image 2 before a scene is attached', () => {
    const collection = referenceImagesOf({
      person: image('person'),
      references: [],
    });

    const [person] = collection.mapping();

    assert.strictEqual(person?.tag, 'ref_image_1');
    assert.strictEqual(person?.imageNumber, 2);
  });

  it.prop(
    'gives each optional reference the tag and number its reference map entry shows',
    {
      optionalCount: OptionalCount,
    },
    ({ optionalCount }) => {
      const collection = collectionWith(optionalCount);

      const slots = Array.map(collection.optionalSlots(), ({ imageNumber, reference, tag }) => {
        return {
          imageNumber,
          key: reference.key,
          tag,
        };
      });

      const mapped = Array.map(Array.drop(collection.mapping(), 2), ({ imageNumber, key, tag }) => {
        return {
          imageNumber,
          key,
          tag,
        };
      });

      assert.deepStrictEqual(slots, mapped);
    },
  );

  it.prop(
    'accepts exactly the tags of the numbered images',
    {
      optionalCount: OptionalCount,
      position: CitedPosition,
    },
    ({ optionalCount, position }) => {
      return collectionWith(optionalCount).isImageTag(`ref_image_${position}`) === position < optionalCount + 2;
    },
  );

  it.prop(
    'accepts text citing exactly the numbered images',
    {
      optionalCount: OptionalCount,
      position: CitedPosition,
    },
    ({ optionalCount, position }) => {
      return Result.isSuccess(collectionWith(optionalCount).requireCitations(`Use <ref_image_${position}>.`)) === position < optionalCount + 2;
    },
  );

  it.each([
    {
      tag: 'ref_image_02',
    },
    {
      tag: 'ref_image_007',
    },
    {
      tag: 'ref_image_00',
    },
    {
      tag: 'ref_image_',
    },
    {
      tag: 'image_1',
    },
    {
      tag: 'ref_image_1 ',
    },
  ])('rejects the non-canonical tag $tag as an image tag', ({ tag }) => {
    assert.isFalse(collectionWith(8).isImageTag(tag));
  });

  it.each([
    {
      tag: 'ref_image_02',
    },
    {
      tag: 'ref_image_007',
    },
    {
      tag: 'ref_image_00',
    },
  ])('rejects text citing the non-canonical tag $tag', ({ tag }) => {
    const citations = collectionWith(8).requireCitations(`Use <${tag}>.`);

    assert.isTrue(Result.isFailure(citations));
  });

  it.prop(
    'treats only the first tag as the scene',
    {
      position: CitedPosition,
    },
    ({ position }) => {
      return collectionWith(0).isSceneTag(`ref_image_${position}`) === (position === 0);
    },
  );

  it.each([
    {
      key: 'scene',
    },
    {
      key: 'person',
    },
    {
      key: 'ref_image_2',
    },
    {
      key: '../outfit',
    },
    {
      key: 'Outfit',
    },
    {
      key: '',
    },
    {
      key: pipe('x', String.repeat(41)),
    },
  ])('rejects the optional reference key $key', ({ key }) => {
    assert.isFalse(isReferenceKey(key));
  });

  it.prop(
    'accepts every short lowercase optional reference key that names no reserved slot',
    {
      key: ReferenceKeyCandidate,
    },
    ({ key }) => {
      return isReferenceKey(key) === !isReservedKey(key);
    },
  );

  it('requires the key of a new optional reference', () => {
    assert.isTrue(Result.isFailure(WITHOUT_REFERENCES.requireNewReference(undefined, 'The jacket')));
  });

  it.each([
    {
      purpose: ' ',
    },
    {
      purpose: '',
    },
    {
      purpose: pipe('x', String.repeat(501)),
    },
  ])('rejects the optional reference purpose $purpose', ({ purpose }) => {
    assert.isTrue(Result.isFailure(requireNewReferencePurpose(purpose)));
  });

  it.prop(
    'accepts exactly the optional reference purposes with visible text',
    {
      purpose: BoundedPurpose,
    },
    ({ purpose }) => {
      return Result.isSuccess(requireNewReferencePurpose(purpose)) === String.isNonEmpty(String.trim(purpose));
    },
  );
});
