import { Predicate } from 'effect';

/**
 * Freezes a value and every object or array nested in it, in place.
 */
const deepFreeze = <Value>(value: Value): Value => {
  if (!Predicate.isObjectOrArray(value)) {
    return value;
  }

  for (const child of Object.values(value)) {
    deepFreeze(child);
  }

  return Object.freeze(value);
};

/**
 * Returns a deeply frozen copy of JSON-like state.
 * Cloning first leaves the caller's value untouched and makes the snapshot independent of later changes.
 */
export const immutableSnapshot = <Value>(value: Value): Value => {
  return deepFreeze(structuredClone(value));
};
