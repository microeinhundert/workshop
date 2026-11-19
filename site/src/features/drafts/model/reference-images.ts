import { Array, ByteSize, Iterable, Option, pipe, Predicate, Result, Schema, String } from 'effect';

import { textOr } from '@/shared/lib/text';
import { MissingReferenceError, ValidationError } from '@/shared/model/domain-errors';
import { type ImageReference, ImageReferenceSchema } from '@/shared/model/images';

/**
 * The roles of the primary images in generation order: the scene is image 1, the person image 2. Optional references
 * follow them and cannot use their names as keys.
 */
const PRIMARY_ROLES = ['scene', 'person'] as const;

/**
 * The prefix of the tags that cite attached images by zero-based position, as in `ref_image_0`.
 */
const REFERENCE_TAG_PREFIX = 'ref_image_';

/**
 * Matches every reference tag cited in a text, whether or not it names a numbered image.
 */
const REFERENCE_TAG_PATTERN = new RegExp(`${REFERENCE_TAG_PREFIX}\\d+`, 'gu');

/**
 * Whether text starts like a reference tag, which keys and element ids may not, so they never read as an image.
 */
const isReferenceTagLike = String.startsWith(REFERENCE_TAG_PREFIX);

/**
 * Most optional references a draft may carry next to the scene and person.
 */
const MAX_ADDITIONAL_REFERENCES = 8;

/**
 * Combined size limit of all reference images sent with one generation.
 */
const MAX_REFERENCE_SIZE = ByteSize.mebibytes(20);

/**
 * Longest description of what to use from a reference.
 */
const MAX_PURPOSE_LENGTH = 500;

/**
 * Reference keys are short lowercase identifiers such as `outfit` or `shoes`.
 */
const REFERENCE_KEY_PATTERN = /^[a-z][a-z0-9_-]{0,39}$/u;

/**
 * Roles an uploaded image can take on a draft.
 */
export const ImageRoleSchema = Schema.Literals(['scene', 'person', 'reference']);

/**
 * Roles an uploaded image can take on a draft.
 */
export type ImageRole = typeof ImageRoleSchema.Type;

/**
 * Additional reference image, which always carries its prompt key and purpose.
 */
export const OptionalReferenceSchema = Schema.Struct({
  ...ImageReferenceSchema.fields,
  key: Schema.String,
  purpose: Schema.String,
});

/**
 * Additional reference image, which always carries its prompt key and purpose.
 */
export type OptionalReference = typeof OptionalReferenceSchema.Type;

/**
 * The attached images of a draft or generation input: scene, person and optional references.
 */
export const ReferenceSetSchema = Schema.Struct({
  person: Schema.optional(ImageReferenceSchema),
  references: Schema.Array(OptionalReferenceSchema),
  scene: Schema.optional(ImageReferenceSchema),
});

/**
 * The attached images of a draft or generation input: scene, person and optional references.
 */
export type ReferenceSet = typeof ReferenceSetSchema.Type;

/**
 * Type guard for the roles an uploaded image can take.
 */
const isImageRole = Schema.is(ImageRoleSchema);

/**
 * A numbered image slot: the tag that cites it and its one-based image number.
 */
export interface ImageSlot {
  readonly imageNumber: number;
  readonly tag: string;
}

/**
 * The slot at a zero-based position in the generation request.
 */
const slotAt = (position: number): ImageSlot => {
  return { imageNumber: position + 1, tag: `${REFERENCE_TAG_PREFIX}${position}` };
};

/**
 * The slots of the primary images, scene first. Their positions are fixed, so the person stays image 2 even before a
 * scene is attached.
 */
const PRIMARY_SLOTS = Array.map(PRIMARY_ROLES, (role, position) => {
  return { ...slotAt(position), role };
});

/**
 * One attached image with its slot name, tag and image number.
 */
interface SlottedImage extends ImageSlot {
  readonly image: ImageReference;
  readonly slot: string;
}

/**
 * Attached primary images, scene first, skipping missing ones.
 */
const primaryImages = (images: Pick<ReferenceSet, 'person' | 'scene'>) => {
  return Array.flatMap(PRIMARY_SLOTS, ({ role, ...slot }) => {
    const attached = Option.map(Option.fromNullishOr(images[role]), (image): SlottedImage => {
      return { ...slot, image, slot: role };
    });

    return Array.fromOption(attached);
  });
};

/**
 * Whether a name is reserved for a primary role or reads as a reference tag.
 */
const isReservedName = (name: string) => {
  return Array.contains(PRIMARY_ROLES, name) || isReferenceTagLike(name);
};

/**
 * Whether an optional reference with the given key is attached.
 */
const hasReferenceKey = (references: readonly OptionalReference[], key: string) => {
  return Array.some(references, (reference) => {
    return reference.key === key;
  });
};

/**
 * Validates an optional reference key, rejecting primary roles and image tags that would
 * make the reference map ambiguous.
 */
const requireReferenceKey = (key: string): Result.Result<string, ValidationError> => {
  const isValidKey = REFERENCE_KEY_PATTERN.test(key) && !isReservedName(key);

  if (!isValidKey) {
    return Result.fail(ValidationError.make({ message: 'Use a short lowercase reference key, such as outfit or shoes' }));
  }

  return Result.succeed(key);
};

/**
 * Validates what to use from a reference and returns it trimmed.
 */
const requireReferencePurpose = (purpose: string): Result.Result<string, ValidationError> => {
  const trimmed = String.trim(purpose);

  if (String.isEmpty(trimmed) || String.length(purpose) > MAX_PURPOSE_LENGTH) {
    return Result.fail(ValidationError.make({ message: 'Describe what to use from this reference in 1–500 characters' }));
  }

  return Result.succeed(trimmed);
};

/**
 * Fails when a new reference key would exceed the reference limit; replacing an existing
 * key is always allowed.
 */
const requireReferenceCapacity = (references: readonly OptionalReference[], key: string): Result.Result<void, MissingReferenceError | ValidationError> => {
  if (Array.length(references) >= MAX_ADDITIONAL_REFERENCES && !hasReferenceKey(references, key)) {
    return Result.fail(ValidationError.make({ message: 'Use at most eight additional references (ten images including scene and person)' }));
  }

  return Result.void;
};

/**
 * Fails with MissingReferenceError when no reference with the given key is attached.
 */
const requireReferenceExists = (references: readonly OptionalReference[], key: string): Result.Result<void, MissingReferenceError | ValidationError> => {
  if (!hasReferenceKey(references, key)) {
    return Result.fail(MissingReferenceError.make({ message: 'That optional reference is not attached to this draft' }));
  }

  return Result.void;
};

/**
 * Owns a draft's or generation's images: their numbering (the scene and person first, then optional references in
 * saved order), each image's number and tag, which tags cite an attached image, the public reference map and the
 * rules for attaching and removing optional references.
 */
export class ReferenceImages extends Schema.Class<ReferenceImages, { readonly brand: unique symbol }>('ReferenceImages')(ReferenceSetSchema) {
  /**
   * Whether a name is reserved for a primary role or reads as a reference tag, so it cannot name a reference key or
   * layout element.
   */
  static isReservedName(name: string) {
    return isReservedName(name);
  }

  /**
   * The slots of the scene and person in generation order; their positions are fixed, attached or not.
   */
  static primarySlots() {
    return PRIMARY_SLOTS;
  }

  /**
   * Images in generation order as `[slot, image]` pairs: scene, person, then optional references as `ref_image_2`
   * onwards.
   */
  entries(): readonly (readonly [string, ImageReference])[] {
    return Array.map(this.slottedImages(), ({ image, slot }) => {
      return [slot, image] as const;
    });
  }

  /**
   * Whether a tag cites one of the numbered images, scene and person included.
   */
  isImageTag(tag: string) {
    return Array.some(Array.makeBy(this.imageCount(), slotAt), (slot) => {
      return slot.tag === tag;
    });
  }

  /**
   * Whether a tag cites the scene, the image every edit is applied to.
   */
  isSceneTag(tag: null | string) {
    return Array.some(PRIMARY_SLOTS, (slot) => {
      return slot.role === 'scene' && slot.tag === tag;
    });
  }

  /**
   * The entries that stay attached when an image is attached in the given role, or as an optional reference under
   * the given key: the image it replaces drops out.
   */
  keptAfterAttaching(role: ImageRole, key: string) {
    return Array.filter(this.entries(), ([slot, image]) => {
      const isReplaced = slot === role || (role === 'reference' && image.key === key);

      return !isReplaced;
    });
  }

  /**
   * Reference map that tells the client and the model which image number and tag each attached image has.
   */
  mapping() {
    return Array.map(this.slottedImages(), ({ image, imageNumber, slot, tag }) => {
      return { id: image.id, image_number: imageNumber, key: textOr(image.key, slot), purpose: textOr(image.purpose, slot), role: slot, tag };
    });
  }

  /**
   * The optional references in generation order with their tags and image numbers; they follow the primary images.
   */
  optionalSlots() {
    return Array.map(this.references, (reference: OptionalReference, position) => {
      return { ...slotAt(position + Array.length(PRIMARY_SLOTS)), reference };
    });
  }

  /**
   * Fails unless the key is valid and an optional reference is attached under it.
   */
  requireAttached(key: string) {
    return Result.gen(this, function* () {
      yield* requireReferenceKey(key);
      yield* requireReferenceExists(this.references, key);
    });
  }

  /**
   * Fails when text cites a `ref_image_N` tag that is not the tag of a numbered image.
   */
  requireCitations(text: string): Result.Result<void, ValidationError> {
    const citesUnknownImage = pipe(
      text,
      String.matchAll(REFERENCE_TAG_PATTERN),
      Iterable.some(([tag]) => {
        return !this.isImageTag(tag);
      }),
    );

    if (citesUnknownImage) {
      return Result.fail(ValidationError.make({ message: 'The prompt or layout cites an image that is not attached; read the draft reference_map' }));
    }

    return Result.void;
  }

  /**
   * Checks that an optional reference key and purpose are valid and that there is room for another reference
   * (replacing a key always fits), and returns the trimmed purpose to store.
   */
  requireNewReference(key: string, purpose: string) {
    return Result.gen(this, function* () {
      yield* requireReferenceKey(key);
      const validPurpose = yield* requireReferencePurpose(purpose);
      yield* requireReferenceCapacity(this.references, key);

      return validPurpose;
    });
  }

  /**
   * The scene and person images, failing with MissingReferenceError until both are attached.
   */
  requirePair(): Result.Result<{ readonly person: ImageReference; readonly scene: ImageReference }, MissingReferenceError> {
    const { person, scene } = this;

    if (Predicate.isNullish(scene) || Predicate.isNullish(person)) {
      return Result.fail(MissingReferenceError.make({ message: 'Add scene and person images first' }));
    }

    return Result.succeed({ person, scene });
  }

  /**
   * Number of numbered images: the two primary slots plus every optional reference.
   */
  private imageCount() {
    return Array.length(PRIMARY_SLOTS) + Array.length(this.references);
  }

  /**
   * Attached images in generation order with their slot names, tags and image numbers.
   */
  private slottedImages() {
    const optional = Array.map(this.optionalSlots(), ({ reference, ...slot }): SlottedImage => {
      return { ...slot, image: reference, slot: slot.tag };
    });

    return Array.appendAll(primaryImages(this), optional);
  }
}

/**
 * The attached images of a draft or generation input, in generation order.
 */
export const referenceImagesOf = ({ person, references, scene }: ReferenceSet) => {
  return ReferenceImages.make({ person, references, scene });
};

/**
 * Validates a requested image role.
 */
export const requireImageRole = (role: string): Result.Result<ImageRole, ValidationError> => {
  if (!isImageRole(role)) {
    return Result.fail(ValidationError.make({ message: 'Invalid image role' }));
  }

  return Result.succeed(role);
};

/**
 * Fails when the combined size of the reference images exceeds the budget.
 */
export const requireReferenceBudget = (bytes: number): Result.Result<void, ValidationError> => {
  if (ByteSize.isGreaterThan(ByteSize.bytes(bytes), MAX_REFERENCE_SIZE)) {
    return Result.fail(ValidationError.make({ message: 'Combined reference images must be at most 20 MiB; use smaller images or remove an optional reference' }));
  }

  return Result.void;
};

/**
 * Fails with MissingReferenceError when a reference's stored image has vanished, so the
 * user attaches it again instead of generating with a gap.
 */
export const requireStoredReference = <Asset>(asset: Option.Option<Asset>): Result.Result<Asset, MissingReferenceError> => {
  return Result.fromOption(asset, () => {
    return MissingReferenceError.make({ message: 'A saved reference image is unavailable; attach it again before generating' });
  });
};
