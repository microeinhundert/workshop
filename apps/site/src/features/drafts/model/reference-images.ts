import { Array, Iterable, Option, pipe, Predicate, Result, Schema, String, Struct, Tuple } from 'effect';

import type { ImageRole } from '#src/features/drafts/model/image-role.ts';
import { textOr } from '#src/shared/lib/present-text.ts';
import { ImageIdSchema } from '#src/shared/model/identifiers.ts';
import { ImageNumberSchema } from '#src/shared/model/image-number.ts';
import { type ImageReference, ImageReferenceSchema } from '#src/shared/model/images.ts';
import { MissingReferenceError, ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * The roles of the primary images in generation order: the scene is image 1, the person image 2. Optional references
 * follow them and cannot use their names as keys.
 */
const PRIMARY_ROLES = Tuple.make('scene', 'person');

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
 * Longest description of what to use from a reference.
 */
const MAX_PURPOSE_LENGTH = 500;

/**
 * Reference keys are short lowercase identifiers such as `outfit` or `shoes`.
 */
const REFERENCE_KEY_PATTERN = /^[a-z][a-z0-9_-]{0,39}$/u;

/**
 * The rule every reference key follows, which a rejected key is told.
 */
const REFERENCE_KEY_RULE = 'Use a short lowercase reference key, such as outfit or shoes';

/**
 * Whether a name is reserved for a primary role or reads as a reference tag.
 */
const isReservedName = (name: string) => {
  return Array.contains(PRIMARY_ROLES, name) || isReferenceTagLike(name);
};

/**
 * Whether attaching an image in the given role under the given key replaces the reference stored under the other key.
 */
const replacesReference = (role: ImageRole, storedKey: string | undefined, key: string | undefined) => {
  return role === 'reference' && storedKey === key;
};

/**
 * Accepts a reference key that names no primary role and reads as no reference tag, and names the rule otherwise.
 */
const checkUnreservedKey = (key: string) => {
  return !isReservedName(key) || REFERENCE_KEY_RULE;
};

/**
 * The key an optional reference is attached under and the prompt names it by: a short lowercase identifier that is
 * neither a primary role nor reads as a reference tag, so the reference map stays unambiguous.
 */
export const ReferenceKeySchema = Schema.String.check(
  Schema.isPattern(REFERENCE_KEY_PATTERN, {
    message: REFERENCE_KEY_RULE,
  }),
  Schema.makeFilter(checkUnreservedKey),
).pipe(Schema.brand('ReferenceKey'));

/**
 * The key an optional reference is attached under and the prompt names it by.
 */
export type ReferenceKey = typeof ReferenceKeySchema.Type;

/**
 * Additional reference image, which always carries its prompt key and purpose.
 */
const OptionalReferenceSchema = Schema.Struct({
  ...ImageReferenceSchema.fields,
  key: ReferenceKeySchema,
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
  person: Schema.optionalKey(ImageReferenceSchema),
  references: Schema.Array(OptionalReferenceSchema),
  scene: Schema.optionalKey(ImageReferenceSchema),
});

/**
 * The attached images of a draft or generation input: scene, person and optional references.
 */
export type ReferenceSet = typeof ReferenceSetSchema.Type;

/**
 * One attached image of a draft with the tag and number the prompt refers to it by and the role it fills: `scene`,
 * `person` or, for an optional reference, its tag.
 */
export const ReferenceMapEntrySchema = Schema.Struct({
  id: ImageIdSchema,
  imageNumber: ImageNumberSchema,
  key: Schema.String,
  purpose: Schema.String,
  role: Schema.String,
  tag: Schema.String,
});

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
  return {
    imageNumber: position + 1,
    tag: String.concat(REFERENCE_TAG_PREFIX, `${position}`),
  };
};

/**
 * The slots of the primary images, scene first. Their positions are fixed, so the person stays image 2 even before a
 * scene is attached.
 */
const PRIMARY_SLOTS = Array.map(PRIMARY_ROLES, (role, position) => {
  return {
    ...slotAt(position),
    role,
  };
});

/**
 * One attached image with its role, tag and image number.
 */
interface SlottedImage extends ImageSlot {
  readonly image: ImageReference;
  readonly role: string;
}

/**
 * Attached primary images, scene first, skipping missing ones.
 */
const primaryImages = (images: Pick<ReferenceSet, 'person' | 'scene'>) => {
  return Array.flatMap(PRIMARY_SLOTS, (slot) => {
    const attached = Option.map(Option.fromNullishOr(images[slot.role]), (image): SlottedImage => {
      return {
        ...slot,
        image,
      };
    });

    return Array.fromOption(attached);
  });
};

/**
 * Whether an optional reference with the given key is attached.
 */
const hasReferenceKey = (references: readonly OptionalReference[], key: ReferenceKey) => {
  return Array.some(references, (reference) => {
    return reference.key === key;
  });
};

/**
 * Requires the key an optional reference is attached under, which a request for a primary image leaves out.
 */
const requireReferenceKey = (key: ReferenceKey | undefined): Result.Result<ReferenceKey, ValidationError> => {
  if (Predicate.isUndefined(key)) {
    return Result.fail(
      ValidationError.make({
        message: REFERENCE_KEY_RULE,
      }),
    );
  }

  return Result.succeed(key);
};

/**
 * Validates what to use from a reference and returns it trimmed.
 */
const requireReferencePurpose = (purpose: string): Result.Result<string, ValidationError> => {
  const trimmed = String.trim(purpose);

  if (String.isEmpty(trimmed) || String.length(purpose) > MAX_PURPOSE_LENGTH) {
    return Result.fail(
      ValidationError.make({
        message: 'Describe what to use from this reference in 1–500 characters',
      }),
    );
  }

  return Result.succeed(trimmed);
};

/**
 * Fails when a new reference key would exceed the reference limit; replacing an existing
 * key is always allowed.
 */
const requireReferenceCapacity = (references: readonly OptionalReference[], key: ReferenceKey): Result.Result<void, MissingReferenceError | ValidationError> => {
  if (Array.length(references) >= MAX_ADDITIONAL_REFERENCES && !hasReferenceKey(references, key)) {
    return Result.fail(
      ValidationError.make({
        message: 'Use at most eight additional references (ten images including scene and person)',
      }),
    );
  }

  return Result.void;
};

/**
 * Fails with MissingReferenceError when no reference with the given key is attached.
 */
const requireReferenceExists = (references: readonly OptionalReference[], key: ReferenceKey): Result.Result<void, MissingReferenceError | ValidationError> => {
  if (!hasReferenceKey(references, key)) {
    return Result.fail(
      MissingReferenceError.make({
        message: 'That optional reference is not attached to this draft',
      }),
    );
  }

  return Result.void;
};

/**
 * Owns a draft's or generation's images: their numbering (the scene and person first, then optional references in
 * saved order), each image's number and tag, which tags cite an attached image, the public reference map and the
 * rules for attaching and removing optional references.
 */
export class ReferenceImages extends Schema.Class<
  ReferenceImages,
  {
    readonly brand: unique symbol;
  }
>('ReferenceImages')(ReferenceSetSchema) {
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
   * Images in generation order as `[role, image]` pairs: scene, person, then optional references as `ref_image_2`
   * onwards.
   */
  entries(): readonly (readonly [string, ImageReference])[] {
    return Array.map(this.slottedImages(), ({ image, role }) => {
      return Tuple.make(role, image);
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
  keptAfterAttaching(role: ImageRole, key: ReferenceKey | undefined) {
    return Array.filter(this.entries(), ([slot, image]) => {
      return !(slot === role || replacesReference(role, image.key, key));
    });
  }

  /**
   * Reference map that tells the client and the model which image number and tag each attached image has.
   */
  mapping() {
    return Array.map(this.slottedImages(), ({ image, ...slotted }): typeof ReferenceMapEntrySchema.Type => {
      return {
        ...slotted,
        id: image.id,
        key: textOr(image.key, slotted.role),
        purpose: textOr(image.purpose, slotted.role),
      };
    });
  }

  /**
   * The optional references in generation order with their tags and image numbers; they follow the primary images.
   */
  optionalSlots() {
    return Array.map(this.references, (reference: OptionalReference, position) => {
      return {
        ...slotAt(position + Array.length(PRIMARY_SLOTS)),
        reference,
      };
    });
  }

  /**
   * Fails unless an optional reference is attached under the key.
   */
  requireAttached(key: ReferenceKey) {
    return requireReferenceExists(this.references, key);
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
      return Result.fail(
        ValidationError.make({
          message: 'The prompt or layout cites an image that is not attached; read the draft referenceMap',
        }),
      );
    }

    return Result.void;
  }

  /**
   * Checks that an optional reference has its key and a valid purpose and that there is room for another reference
   * (replacing a key always fits), and returns the key and the trimmed purpose to store.
   */
  requireNewReference(key: ReferenceKey | undefined, purpose: string) {
    return Result.gen(this, function* () {
      const validKey = yield* requireReferenceKey(key);
      const validPurpose = yield* requireReferencePurpose(purpose);
      yield* requireReferenceCapacity(this.references, validKey);

      return {
        key: validKey,
        purpose: validPurpose,
      };
    });
  }

  /**
   * The scene and person images, failing with MissingReferenceError until both are attached.
   */
  requirePair(): Result.Result<
    {
      readonly person: ImageReference;
      readonly scene: ImageReference;
    },
    MissingReferenceError
  > {
    const { person, scene } = this;

    if (Predicate.isNullish(scene) || Predicate.isNullish(person)) {
      return Result.fail(
        MissingReferenceError.make({
          message: 'Add scene and person images first',
        }),
      );
    }

    return Result.succeed({
      person,
      scene,
    });
  }

  /**
   * Number of numbered images: the two primary slots plus every optional reference.
   */
  private imageCount() {
    return Array.length(PRIMARY_SLOTS) + Array.length(this.references);
  }

  /**
   * Attached images in generation order with their roles, tags and image numbers.
   */
  private slottedImages() {
    const optional = Array.map(this.optionalSlots(), ({ reference, ...slot }): SlottedImage => {
      return {
        ...slot,
        image: reference,
        role: slot.tag,
      };
    });

    return Array.appendAll(primaryImages(this), optional);
  }
}

/**
 * The attached images of a draft or generation input, in generation order.
 */
export const referenceImagesOf = (set: ReferenceSet) => {
  return ReferenceImages.make(Struct.pick(set, ['person', 'references', 'scene']));
};
