import { assert, describe, it } from '@effect/vitest';
import { assertFailure, assertNone, assertSome } from '@effect/vitest/utils';
import { Result } from 'effect';

import { referenceImagesOf, ReferenceKeySchema } from '#src/features/drafts/model/reference-images.ts';
import { citedReference, referenceLabel, requireReferenceImage, type ResultReferenceRole, resultReferences } from '#src/features/results/model/result-references.ts';
import { ImageIdSchema } from '#src/shared/model/identifiers.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { OUTFIT_REFERENCE, RESULT_REFERENCES } from '#tests/helpers/result-references.ts';

/**
 * The images a generation was submitted with: a scene, a person and an outfit reference.
 */
const SUBMITTED_IMAGES = referenceImagesOf({
  person: {
    id: ImageIdSchema.make('person-image'),
  },
  references: [
    {
      id: ImageIdSchema.make('outfit-image'),
      key: ReferenceKeySchema.make('outfit'),
      purpose: 'The jacket',
    },
  ],
  scene: {
    id: ImageIdSchema.make('scene-image'),
  },
});

/**
 * The label each role shows a reference by.
 */
const LABELS: readonly {
  readonly expected: string;
  readonly key: string;
  readonly role: ResultReferenceRole;
}[] = [
  {
    expected: 'Scene',
    key: 'scene',
    role: 'scene',
  },
  {
    expected: 'Person',
    key: 'person',
    role: 'person',
  },
  {
    expected: 'outfit',
    key: 'outfit',
    role: 'reference',
  },
];

describe('Result references', () => {
  it('lists the scene, the person and every additional reference with its role, key, tag and number', () => {
    const references = resultReferences(SUBMITTED_IMAGES);

    assert.deepStrictEqual(references, [
      {
        imageNumber: 1,
        key: 'scene',
        role: 'scene',
        tag: 'ref_image_0',
      },
      {
        imageNumber: 2,
        key: 'person',
        role: 'person',
        tag: 'ref_image_1',
      },
      {
        imageNumber: 3,
        key: 'outfit',
        role: 'reference',
        tag: 'ref_image_2',
      },
    ]);
  });

  it('finds the stored image of a reference by its number', () => {
    assert.deepStrictEqual(requireReferenceImage(SUBMITTED_IMAGES, 3), Result.succeed(ImageIdSchema.make('outfit-image')));
  });

  it('fails as not found for a number the generation has no image for', () => {
    const found = requireReferenceImage(SUBMITTED_IMAGES, 4);

    assertFailure(
      found,
      NotFoundError.make({
        message: 'This generation has no such reference image',
      }),
    );
  });

  it.each(LABELS)('labels the $role reference $expected', ({ expected, key, role }) => {
    assert.strictEqual(
      referenceLabel({
        key,
        role,
      }),
      expected,
    );
  });

  it('finds the reference a tag cites', () => {
    assertSome(citedReference(RESULT_REFERENCES, 'ref_image_2'), OUTFIT_REFERENCE);
  });

  it('finds no reference for a missing source', () => {
    assertNone(citedReference(RESULT_REFERENCES, null));
  });
});
