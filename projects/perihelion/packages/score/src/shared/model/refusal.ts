import { Array, Option, Predicate } from 'effect';

/**
 * A rule of `SPECIFICATION.md` that a Schema of this package refuses a document by.
 */
export type Rule =
  | 'acts-length'
  | 'anchors-in-order'
  | 'clip-count'
  | 'clip-crossing'
  | 'clip-in-show'
  | 'clip-resync'
  | 'clips-in-order'
  | 'cut-has-no-fade'
  | 'drop-in-phrase'
  | 'drop-lift'
  | 'fades-in-clip'
  | 'grid-tempo'
  | 'known-names'
  | 'lane-group'
  | 'laser-lane'
  | 'no-empty-object'
  | 'one-act-id'
  | 'one-clip-id'
  | 'one-confetti-shot'
  | 'one-lane-per-effect'
  | 'one-name-once'
  | 'onsets-in-order'
  | 'palette-names'
  | 'picture-budget'
  | 'reaction-has-light'
  | 'same-track'
  | 'slow-energy'
  | 'small-numbers'
  | 'sound-length'
  | 'sound-start'
  | 'step-has-phaser';

/**
 * Where a value stands in a document: the names of the fields and the indices that lead to it.
 */
export type DocumentPath = readonly (number | string)[];

/**
 * Why a document is refused, and the field it is refused for.
 */
export interface Refusal {
  readonly issue: string;
  readonly path: DocumentPath;
}

/**
 * A refusal by a rule, whose name the message ends with.
 */
export const refusedBy = (rule: Rule, { issue, path }: Refusal): Refusal => {
  return {
    issue: `${issue} (${rule})`,
    path,
  };
};

/**
 * What a check of the client's schemas found, by the rule of this format that it holds.
 */
export const heldBy = (rule: Rule, found: boolean | Refusal): Option.Option<Refusal> => {
  if (Predicate.isBoolean(found)) {
    return Option.none();
  }

  return Option.some(refusedBy(rule, found));
};

/**
 * A refusal, where what it refuses does not hold.
 */
export const refusedUnless = (isFine: boolean, refusal: Refusal): Option.Option<Refusal> => {
  if (isFine) {
    return Option.none();
  }

  return Option.some(refusal);
};

/**
 * What is wrong with the elements of a list, each asked for by itself.
 */
export const refusalsOf = <Element>(elements: readonly Element[], refusalOf: (element: Element, index: number) => Option.Option<Refusal>): readonly Refusal[] => {
  return Array.getSomes(Array.map(elements, refusalOf));
};
