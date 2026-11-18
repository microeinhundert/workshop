/** Freeze owned JSON-like state; callers receive independent copies at boundaries. */
export function immutableSnapshot<A>(value: A): A {
  return freeze(structuredClone(value));
}

function freeze<A>(value: A): A {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}
