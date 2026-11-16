import { ValidationError, MissingReferenceError } from './errors.js';

export const MAX_ADDITIONAL_REFERENCES = 8;
export const MAX_REFERENCE_BYTES = 20 * 1024 * 1024;

export function requireReferenceKey(key) {
  if (
    typeof key !== 'string' ||
    !/^[a-z][a-z0-9_-]{0,39}$/.test(key) ||
    ['scene', 'person'].includes(key) ||
    key.startsWith('ref_image_')
  )
    throw new ValidationError(
      'Use a short lowercase reference key, such as outfit or shoes',
    );
  return key;
}
export function requireReferencePurpose(purpose) {
  if (typeof purpose !== 'string' || !purpose.trim() || purpose.length > 500)
    throw new ValidationError(
      'Describe what to use from this reference in 1–500 characters',
    );
  return purpose.trim();
}
export function requireReferenceCapacity(references, key) {
  if (
    references.length >= MAX_ADDITIONAL_REFERENCES &&
    !references.some((item) => item.key === key)
  )
    throw new ValidationError(
      'Use at most eight additional references (ten images including scene and person)',
    );
}
export function requireReferenceExists(references, key) {
  if (!references.some((item) => item.key === key))
    throw new MissingReferenceError(
      'That optional reference is not attached to this draft',
    );
}
export function requireReferenceBudget(bytes) {
  if (bytes > MAX_REFERENCE_BYTES)
    throw new ValidationError(
      'Combined reference images must be at most 20 MiB; use smaller images or remove an optional reference',
    );
}
export function requireStoredReference(asset) {
  if (!asset)
    throw new MissingReferenceError(
      'A saved reference image is unavailable; attach it again before generating',
    );
  return asset;
}
export function requirePromptReferences(text, count) {
  for (const match of text.matchAll(/ref_image_(\d+)/g)) {
    if (Number(match[1]) >= count)
      throw new ValidationError(
        'The prompt or layout cites an image that is not attached; read the draft reference_map',
      );
  }
}
