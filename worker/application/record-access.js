import { requireGenerationKind } from '../domain/bulk-generation.js';
import {
  requireComposition,
  requireGeneration,
  requireVisibleGeneration,
} from './guards.js';

/** One authorization boundary for user-scoped draft and generation reads. */
export class RecordAccess {
  constructor({ compositions, generations }) {
    this.compositions = compositions;
    this.generations = generations;
  }

  async composition(id) {
    return requireComposition(await this.compositions.get(id));
  }

  async generation(ref, message) {
    await this.composition(ref.draftId);
    const generation = requireGeneration(await this.generations.get(ref), message);
    requireVisibleGeneration(generation);
    requireGenerationKind(generation, false);
    return generation;
  }
}
