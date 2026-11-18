import { Array, Option, Result } from 'effect';

import { requireReferencePair } from '@/features/drafts/model/guards';
import { immutableSnapshot } from '@/shared/lib/snapshot';
import { textOr } from '@/shared/lib/text';
import type { ImageReference, OptionalReference, ReferenceSet } from '@/shared/model/types';

/**
 * Primary roles in generation order: the scene is image 1, the person image 2.
 */
const PRIMARY_ROLES = ['scene', 'person'] as const;

/**
 * Number of image slots the primary roles occupy ahead of optional references.
 */
const PRIMARY_IMAGE_COUNT = 2;

/**
 * One attached image with its slot name and zero-based position in the generation request.
 */
interface SlottedImage {
  readonly image: ImageReference;
  readonly index: number;
  readonly slot: string;
}

/**
 * Attached primary images, scene first, skipping missing ones. Their positions are fixed, so
 * the person stays image 2 even before a scene is attached.
 */
const primaryImages = (images: Pick<ReferenceSet, 'person' | 'scene'>) => {
  return Array.flatMap(PRIMARY_ROLES, (role, index) => {
    const attached = Option.map(Option.fromNullishOr(images[role]), (image): SlottedImage => {
      return { image: structuredClone(image), index, slot: role };
    });

    return Array.fromOption(attached);
  });
};

/**
 * Optional references; they follow the two primary images, so their slots start at
 * `ref_image_2`.
 */
const additionalImages = (references: readonly OptionalReference[]) => {
  return Array.map(references, (reference, position): SlottedImage => {
    const index = position + PRIMARY_IMAGE_COUNT;

    return { image: structuredClone(reference), index, slot: `ref_image_${index}` };
  });
};

/**
 * Owns deterministic ordering of primary and optional generation references.
 */
export class ReferenceImages {
  readonly additional: readonly OptionalReference[];
  readonly person?: ImageReference;
  readonly scene?: ImageReference;

  /**
   * Snapshots the draft's images so the collection cannot change afterwards.
   */
  constructor({ person, references = [], scene }: ReferenceSet) {
    this.additional = immutableSnapshot(references);
    this.person = immutableSnapshot(person);
    this.scene = immutableSnapshot(scene);
    Object.freeze(this);
  }

  /**
   * Images in generation order as `[slot, image]` pairs: scene, person, then optional
   * references as `ref_image_2` onwards.
   */
  entries(): [string, ImageReference][] {
    return Array.map(this.slottedImages(), ({ image, slot }): [string, ImageReference] => {
      return [slot, image];
    });
  }

  /**
   * Reference map that tells the client and the model which image number and tag each
   * attached image has.
   */
  mapping() {
    return Array.map(this.slottedImages(), ({ image, index, slot }) => {
      return {
        id: image.id,
        image_number: index + 1,
        key: textOr(image.key, slot),
        purpose: textOr(image.purpose, slot),
        role: slot,
        tag: `ref_image_${index}`,
      };
    });
  }

  /**
   * Fails until both the scene and the person image are attached.
   */
  requirePair() {
    return Result.gen(this, function* () {
      yield* requireReferencePair(this);

      return this;
    });
  }

  /**
   * Attached images in generation order with their slot names and positions.
   */
  slottedImages() {
    return Array.appendAll(primaryImages(this), additionalImages(this.additional));
  }
}
