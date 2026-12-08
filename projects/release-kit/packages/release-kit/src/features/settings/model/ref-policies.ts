import { Array, Equivalence, Order, pipe, String } from 'effect';

import type { RefPolicy, StoredRefPolicy } from '#src/shared/model/github-settings.ts';

/**
 * Orders refs by name, then branches before tags.
 */
const REF_ORDER = Order.combine(
  Order.mapInput(String.Order, (ref: RefPolicy) => {
    return ref.name;
  }),
  Order.mapInput(String.Order, (ref: RefPolicy) => {
    return ref.type;
  }),
);

/**
 * Whether two refs are the same branch or tag pattern.
 */
const sameRef = Equivalence.make((first: RefPolicy, second: RefPolicy) => {
  return first.name === second.name && first.type === second.type;
});

/**
 * Whether two lists of refs, each in {@link REF_ORDER}, hold the same refs.
 */
export const sameRefs = Array.makeEquivalence(sameRef);

/**
 * Whether a list of refs holds a ref.
 */
const holdsRef = Array.containsWith(sameRef);

/**
 * Refs, deduplicated and in {@link REF_ORDER}.
 */
export const sortedRefs = <Ref extends RefPolicy>(refs: readonly Ref[]) => {
  return pipe(refs, Array.dedupeWith(sameRef), Array.sort(REF_ORDER));
};

/**
 * Refs as a person reads them: `branch main, tag widgets@*`.
 */
export const refsText = (refs: readonly RefPolicy[]) => {
  return pipe(
    refs,
    Array.map((ref) => {
      return `${ref.type} ${ref.name}`;
    }),
    Array.join(', '),
  );
};

/**
 * The refs of an environment's custom policies `setup` adds and the stored ones it removes so that the environment
 * accepts the given refs, from the refs it has.
 */
export const refChanges = (refs: readonly RefPolicy[], stored: readonly StoredRefPolicy[]) => {
  return {
    add: Array.differenceWith(sameRef)(refs, stored),
    remove: Array.filter(stored, (ref) => {
      return !holdsRef(refs, ref);
    }),
  };
};
