import { Result } from 'effect';
import type { ReferenceSet, ImageReference, OptionalReference } from './types.ts';
import { requireReferencePair } from './guards.ts';
import { immutableSnapshot } from '../shared/snapshot.ts';

/** Owns deterministic ordering of primary and optional generation references. */
export class ReferenceImages {
  readonly scene?: ImageReference;
  readonly person?: ImageReference;
  readonly additional: readonly OptionalReference[];
  constructor({ scene, person, references = [] }: ReferenceSet) {
    this.scene = immutableSnapshot(scene);
    this.person = immutableSnapshot(person);
    this.additional = immutableSnapshot(references);
    Object.freeze(this);
  }

  requirePair() {
    return requireReferencePair(this).pipe(Result.map(() => this));
  }

  entries(): Array<[string, ImageReference]> {
    return [
      ...(['scene', 'person'] as const)
        .filter((role) => this[role])
        .map(
          (role) => [role, structuredClone(this[role]!)] as [string, ImageReference],
        ),
      ...this.additional.map(
        (reference, index) =>
          [`ref_image_${index + 2}`, structuredClone(reference)] as [
            string,
            ImageReference,
          ],
      ),
    ];
  }
  mapping() {
    return this.entries().map(([role, reference]) => {
      const index =
        role === 'scene' ? 0 : role === 'person' ? 1 : Number(role.slice(10));
      return {
        role,
        id: reference.id,
        key: reference.key || role,
        purpose: reference.purpose || role,
        tag: `ref_image_${index}`,
        image_number: index + 1,
      };
    });
  }
}
