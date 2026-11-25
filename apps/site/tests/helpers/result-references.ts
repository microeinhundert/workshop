import type { ResultReference, ResultReferenceRole } from '#src/features/results/model/result-references.ts';

/**
 * A linked reference image of the generation `draft/result` as its details present it, by role, key and one-based
 * image number.
 */
const linkedReference = (role: ResultReferenceRole, key: string, imageNumber: number): ResultReference => {
  const path = `draft/result/references/${imageNumber}`;

  return {
    downloadUrl: `https://studio.example/download/${path}`,
    imageNumber,
    key,
    previewUrl: `https://studio.example/image/${path}?view=tile&width=480&version=v1`,
    role,
    tag: `ref_image_${imageNumber - 1}`,
  };
};

/**
 * The scene, image 1, cited as `ref_image_0`.
 */
export const SCENE_REFERENCE = linkedReference('scene', 'scene', 1);

/**
 * The person, image 2, cited as `ref_image_1`.
 */
export const PERSON_REFERENCE = linkedReference('person', 'person', 2);

/**
 * An additional outfit reference, image 3, cited as `ref_image_2`.
 */
export const OUTFIT_REFERENCE = linkedReference('reference', 'outfit', 3);

/**
 * The scene, person and outfit references of one generation, in generation order.
 */
export const RESULT_REFERENCES: readonly ResultReference[] = [SCENE_REFERENCE, PERSON_REFERENCE, OUTFIT_REFERENCE];
