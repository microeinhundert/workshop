import { describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Array, Result, Schema } from 'effect';
import { expect } from 'vite-plus/test';

import { referenceImagesOf } from '@/features/drafts/model/reference-images';

/**
 * Numbers of optional references a draft may carry next to the scene and person.
 */
const OptionalCount = Schema.Int.check(Schema.isBetween({ maximum: 8, minimum: 0 }));

/**
 * Zero-based image positions a tag may cite, inside and beyond the numbered images.
 */
const CitedPosition = Schema.Int.check(Schema.isBetween({ maximum: 20, minimum: 0 }));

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
  return { id, mime: 'image/png' };
};

/**
 * A complete reference collection with the given number of optional references.
 */
const collectionWith = (optionalCount: number) => {
  const references = Array.map(positionsOf(optionalCount), (position) => {
    return { ...image(`reference-${position}`), key: `key-${position}`, purpose: `purpose ${position}` };
  });

  return referenceImagesOf({ person: image('person'), references, scene: image('scene') });
};

describe('Reference image numbering', () => {
  it.prop('numbers the scene, the person and every optional reference consecutively', { optionalCount: OptionalCount }, ({ optionalCount }) => {
    const numbering = Array.map(collectionWith(optionalCount).mapping(), ({ image_number: imageNumber, role, tag }) => {
      return [role, tag, imageNumber];
    });

    const optional = Array.map(positionsOf(optionalCount), (position) => {
      return [`ref_image_${position + 2}`, `ref_image_${position + 2}`, position + 3];
    });

    deepStrictEqual(numbering, [['scene', 'ref_image_0', 1], ['person', 'ref_image_1', 2], ...optional]);
  });

  it('keeps the person as image 2 before a scene is attached', () => {
    const [person] = referenceImagesOf({ person: image('person'), references: [] }).mapping();

    expect([person?.tag, person?.image_number]).toStrictEqual(['ref_image_1', 2]);
  });

  it.prop('gives each optional reference the tag and number its reference map entry shows', { optionalCount: OptionalCount }, ({ optionalCount }) => {
    const collection = collectionWith(optionalCount);

    const slots = Array.map(collection.optionalSlots(), ({ imageNumber, reference, tag }) => {
      return { image_number: imageNumber, key: reference.key, tag };
    });

    const mapped = Array.map(Array.drop(collection.mapping(), 2), ({ image_number: imageNumber, key, tag }) => {
      return { image_number: imageNumber, key, tag };
    });

    deepStrictEqual(slots, mapped);
  });
});

describe('Reference tag validity', () => {
  it.prop('accepts exactly the tags of the numbered images', { optionalCount: OptionalCount, position: CitedPosition }, ({ optionalCount, position }) => {
    return collectionWith(optionalCount).isImageTag(`ref_image_${position}`) === position < optionalCount + 2;
  });

  it.prop('accepts text citing exactly the numbered images', { optionalCount: OptionalCount, position: CitedPosition }, ({ optionalCount, position }) => {
    return Result.isSuccess(collectionWith(optionalCount).requireCitations(`Use <ref_image_${position}>.`)) === position < optionalCount + 2;
  });

  it.each(['ref_image_02', 'ref_image_007', 'ref_image_00', 'ref_image_', 'image_1', 'ref_image_1 '])('rejects the non-canonical tag %j as an image tag', (tag) => {
    expect(collectionWith(8).isImageTag(tag)).toBe(false);
  });

  it.each(['ref_image_02', 'ref_image_007', 'ref_image_00'])('rejects text citing the non-canonical tag %j', (tag) => {
    expect(Result.isFailure(collectionWith(8).requireCitations(`Use <${tag}>.`))).toBe(true);
  });

  it.prop('treats only the first tag as the scene', { position: CitedPosition }, ({ position }) => {
    return collectionWith(0).isSceneTag(`ref_image_${position}`) === (position === 0);
  });
});
