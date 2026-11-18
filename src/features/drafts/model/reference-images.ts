import { Result } from 'effect';

import { requireReferencePair } from '@/features/drafts/model/guards';
import { immutableSnapshot } from '@/shared/lib/snapshot';
import type { ImageReference, OptionalReference, ReferenceSet } from '@/shared/model/types';

const PRIMARY_ROLES = ['scene', 'person'] as const;

const imageIndex = (role: string) => {
  if (role === 'scene') {
    return 0;
  }
  if (role === 'person') {
    return 1;
  }
  return Number(role.slice(10));
};

const labelOrRole = (label: string | undefined, role: string) => {
  if (label === undefined || label === '') {
    return role;
  }
  return label;
};

/** Owns deterministic ordering of primary and optional generation references. */
export class ReferenceImages {
  readonly additional: readonly OptionalReference[];
  readonly person?: ImageReference;
  readonly scene?: ImageReference;

  constructor({ person, references = [], scene }: ReferenceSet) {
    this.additional = immutableSnapshot(references);
    this.person = immutableSnapshot(person);
    this.scene = immutableSnapshot(scene);
    Object.freeze(this);
  }

  requirePair() {
    return Result.gen(this, function* () {
      yield* requireReferencePair(this);
      return this;
    });
  }

  entries(): [string, ImageReference][] {
    const primary = PRIMARY_ROLES.flatMap((role): [string, ImageReference][] => {
      const image = this[role];
      if (!image) {
        return [];
      }
      return [[role, structuredClone(image)]];
    });
    const additional = this.additional.map((reference, index): [string, ImageReference] => {
      return [`ref_image_${index + 2}`, structuredClone(reference)];
    });
    return [...primary, ...additional];
  }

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
}
