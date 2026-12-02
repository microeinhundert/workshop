import { Array, Function, Match, Option, Result, Schema, Struct } from 'effect';

import type { ReferenceImages, ReferenceMapEntrySchema } from '#src/features/drafts/model/reference-images.ts';
import { addressedInput, type ImageId } from '#src/shared/model/identifiers.ts';
import { ImageNumberSchema } from '#src/shared/model/image-number.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';

/**
 * The role a reference image of a generation fills: the scene, the person or an additional reference.
 */
const ResultReferenceRoleSchema = Schema.Literals(['scene', 'person', 'reference']);

/**
 * The role a reference image of a generation fills.
 */
export type ResultReferenceRole = typeof ResultReferenceRoleSchema.Type;

/**
 * One reference image a finished generation was submitted with, as its detail page shows it: its role, the key and
 * tag the prompt cites it by, its one-based image number, its thumbnail and the download of its original.
 */
export const ResultReferenceSchema = Schema.Struct({
  downloadUrl: Schema.String,
  imageNumber: ImageNumberSchema,
  key: Schema.String,
  previewUrl: Schema.String,
  role: ResultReferenceRoleSchema,
  tag: Schema.String,
});

/**
 * One reference image of a finished generation as its detail page shows it.
 */
export type ResultReference = typeof ResultReferenceSchema.Type;

/**
 * A reference image of a generation before the links to its thumbnail and original are added.
 */
export type UnlinkedResultReference = Omit<ResultReference, 'downloadUrl' | 'previewUrl'>;

/**
 * Addresses one reference image of a generation: the generation, and the one-based number the image has in it.
 */
export const ReferenceAddressSchema = addressedInput({
  imageNumber: ImageNumberSchema,
});

/**
 * Addresses one reference image of a generation.
 */
export type ReferenceAddress = typeof ReferenceAddressSchema.Type;

/**
 * The role of an entry of a reference map: the scene and person by name, every optional reference as a reference.
 */
const roleOf = (entry: typeof ReferenceMapEntrySchema.Type): ResultReferenceRole => {
  return Match.value(entry.role).pipe(
    Match.whenOr('scene', 'person', (role) => {
      return role;
    }),
    Match.orElse(Function.constant<ResultReferenceRole>('reference')),
  );
};

/**
 * The reference images of a generation in generation order, scene and person first.
 */
export const resultReferences = (images: ReferenceImages): readonly UnlinkedResultReference[] => {
  return Array.map(images.mapping(), (entry) => {
    return {
      imageNumber: entry.imageNumber,
      key: entry.key,
      role: roleOf(entry),
      tag: entry.tag,
    };
  });
};

/**
 * The stored image of the reference with the given number, failing as not found when the generation has none.
 */
export const requireReferenceImage = (images: ReferenceImages, imageNumber: number): Result.Result<ImageId, NotFoundError> => {
  const found = Array.findFirst(images.mapping(), (entry) => {
    return entry.imageNumber === imageNumber;
  });

  return Result.fromOption(Option.map(found, Struct.get('id')), () => {
    return NotFoundError.make({
      message: 'This generation has no such reference image',
    });
  });
};

/**
 * The stored bytes of a reference image, failing as not found when storage no longer holds them.
 */
export const requireStoredReference = <Asset>(found: Option.Option<Asset>): Result.Result<Asset, NotFoundError> => {
  return Result.fromOption(found, () => {
    return NotFoundError.make({
      message: 'This reference image is no longer stored',
    });
  });
};

/**
 * The short label a reference is shown by: Scene, Person, or the key of an additional reference.
 */
export const referenceLabel = ({ key, role }: Pick<UnlinkedResultReference, 'key' | 'role'>) => {
  return Match.value(role).pipe(Match.when('scene', Function.constant('Scene')), Match.when('person', Function.constant('Person')), Match.when('reference', Function.constant(key)), Match.exhaustive);
};

/**
 * The reference a tag cites, such as the `from` of a layout row, or none when the tag names none of them.
 */
export const citedReference = (references: readonly ResultReference[], tag: null | string) => {
  return Array.findFirst(references, (reference) => {
    return reference.tag === tag;
  });
};
