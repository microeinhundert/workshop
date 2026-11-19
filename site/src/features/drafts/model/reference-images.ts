import { Array, Iterable, Option, pipe, Result, Schema, String } from 'effect';

import { requireReferencePair } from '@/features/drafts/model/guards';
import { type OptionalReference, type ReferenceSet, ReferenceSetSchema } from '@/features/drafts/model/reference-set';
import { textOr } from '@/shared/lib/text';
import { ValidationError } from '@/shared/model/domain-errors';
import type { ImageReference } from '@/shared/model/images';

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
 * Owns the numbering of a draft's or generation's images: the scene and person first, then optional references in
 * saved order. It decides each image's number and tag, which tags cite an attached image and the public reference map.
 */
export class ReferenceImages extends Schema.Class<ReferenceImages, { readonly brand: unique symbol }>('ReferenceImages')(ReferenceSetSchema) {
  /**
   * Whether a name is reserved for a primary role or reads as a reference tag, so it cannot name a reference key or
   * layout element.
   */
  static isReservedName(name: string) {
    return Array.contains(PRIMARY_ROLES, name) || isReferenceTagLike(name);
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
   * The scene and person images, failing until both are attached.
   */
  requirePair() {
    return requireReferencePair(this);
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
