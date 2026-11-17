import { requireReferencePair } from './guards.js';
import { immutableSnapshot } from '../shared/snapshot.js';

/** Owns deterministic ordering of primary and optional generation references. */
export class ReferenceImages {
  constructor({ scene, person, references = [] }) {
    this.scene = immutableSnapshot(scene);
    this.person = immutableSnapshot(person);
    this.additional = immutableSnapshot(references);
    Object.freeze(this);
  }

  requirePair() {
    requireReferencePair(this);
    return this;
  }

  entries() {
    return [
      ...['scene', 'person']
        .filter((role) => this[role])
        .map((role) => [role, structuredClone(this[role])]),
      ...this.additional.map((reference, index) => [
        `ref_image_${index + 2}`,
        structuredClone(reference),
      ]),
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
