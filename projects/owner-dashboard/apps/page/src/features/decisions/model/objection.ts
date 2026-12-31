import { Function, Option } from 'effect';

import type { Decision } from '#src/features/decisions/model/decision.ts';
import type { OwnerChange } from '#src/shared/model/owner-change.ts';

/**
 * Whether the owner objected to the decision.
 */
export const isObjected = ({ objected }: Decision): boolean => {
  return Option.getOrElse(objected, Function.constFalse);
};

/**
 * Objects to a decision, or takes the objection back where there is one.
 * The button takes it back too, so the answer offers no undo.
 */
export const objectionTo = (decision: Decision): OwnerChange => {
  const objected = !isObjected(decision);

  return {
    answer: Option.some(objected ? 'I look at it at my next check. A comment here helps me see why.' : 'Objection taken back.'),
    collection: 'decisions',
    fieldsAt: (objectedAt) => {
      return {
        objected,
        objectedAt,
      };
    },
    id: decision.id,
    undo: Option.none(),
  };
};
