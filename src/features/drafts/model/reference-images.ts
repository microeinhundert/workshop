import { Result } from 'effect';

import { requireReferencePair } from '@/features/drafts/model/guards';
import { immutableSnapshot } from '@/shared/lib/snapshot';
import type { ImageReference, OptionalReference, ReferenceSet } from '@/shared/model/types';

/**
 * Primary roles in generation order: the scene is image 1, the person image 2.
 */
const PRIMARY_ROLES = ['scene', 'person'] as const;

/**
 * Zero-based image index of a role: scene and person first, then the number in an
 * optional `ref_image_N` slot.
 */
const imageIndex = (role: string) => {
  if (role === 'scene') {
    return 0;
  }

  if (role === 'person') {
    return 1;
  }

  return Number(role.slice(10));
};

/**
 * Label shown in the reference map, falling back to the role for primary images.
 */
const labelOrRole = (label: string | undefined, role: string) => {
  if (label === undefined || label === '') {
    return role;
  }

  return label;
};

/**
 * Attached primary images as `[role, image]` pairs, scene first, skipping missing ones.
 */
const primaryEntries = (images: Pick<ReferenceSet, 'person' | 'scene'>) => {
  return PRIMARY_ROLES.flatMap((role): [string, ImageReference][] => {
    const image = images[role];

    if (!image) {
      return [];
    }

    return [[role, structuredClone(image)]];
  });
};

/**
 * Optional references as `[slot, image]` pairs; they follow the two primary images, so
 * their slots start at `ref_image_2`.
 */
const additionalEntries = (references: readonly OptionalReference[]) => {
  return references.map((reference, index): [string, ImageReference] => {
    return [`ref_image_${index + 2}`, structuredClone(reference)];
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
    return [...primaryEntries(this), ...additionalEntries(this.additional)];
  }

  /**
   * Reference map that tells the client and the model which image number and tag each
   * attached image has.
   */
  mapping() {
    return this.entries().map(([role, reference]) => {
      const index = imageIndex(role);

      return {
        id: reference.id,
        image_number: index + 1,
        key: labelOrRole(reference.key, role),
        purpose: labelOrRole(reference.purpose, role),
        role,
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
}
