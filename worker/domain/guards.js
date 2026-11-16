import {
  ValidationError,
  MissingReferenceError,
  GenerationNotReadyError,
} from './errors.js';

export function requireIdentifier(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(value)) {
    throw new ValidationError('Invalid identifier');
  }
  return value;
}

export function requireImageRole(role) {
  if (!['scene', 'person', 'reference'].includes(role))
    throw new ValidationError('Invalid image role');
}
export function requireReferencePair({ scene, person }) {
  if (!scene || !person)
    throw new MissingReferenceError('Add scene and person images first');
}
export function requireRevisedPrompt(pending) {
  if (pending)
    throw new ValidationError(
      'Save the complete revised composition prompt before generating this fresh version',
    );
}
export function requireGenerationReady(ready, message) {
  if (!ready) throw new GenerationNotReadyError(message);
}
export function requireChoices(choices) {
  if (JSON.stringify(choices).length > 10000)
    throw new ValidationError('Choices too long');
}
export function requireOutfits(outfits) {
  if (!Array.isArray(outfits) || outfits.length > 6)
    throw new ValidationError('Invalid outfits');
}
export function requireEditInstruction(instruction) {
  if (
    typeof instruction !== 'string' ||
    !instruction.trim() ||
    instruction.length > 20000
  )
    throw new ValidationError('Provide the follow-up edit instruction');
}

export function requireOriginalRevisionReferences(parent, referenceMode) {
  if (parent && referenceMode !== 'original')
    throw new ValidationError(
      'This older draft uses a generated base. Create a fresh prompt revision with compose_edit from its completed source version.',
    );
}
