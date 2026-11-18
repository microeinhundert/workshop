import { Predicate } from 'effect';

const deepFreeze = <Value>(value: Value): Value => {
  if (!Predicate.isObjectOrArray(value)) {
    return value;
  }
  for (const child of Object.values(value)) {
    deepFreeze(child);
  }
  return Object.freeze(value);
};

/** Freeze owned JSON-like state; callers receive independent copies at boundaries. */
export const immutableSnapshot = <Value>(value: Value): Value => {
  return deepFreeze(structuredClone(value));
};
