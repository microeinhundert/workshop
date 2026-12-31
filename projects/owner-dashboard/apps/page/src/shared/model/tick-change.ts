import { Option, type Schema, Struct } from 'effect';

import type { OwnerChange } from '#src/shared/model/owner-change.ts';

/**
 * What the owner ticks, or takes the tick from.
 */
interface Tickable extends Pick<OwnerChange, 'collection' | 'id'> {
  /**
   * What the page says to it.
   */
  readonly answer: string;
  /**
   * The field that keeps the tick.
   */
  readonly fieldOf: (isTicked: boolean) => Schema.JsonObject;
  /**
   * Whether it is ticked from now on.
   */
  readonly isTicked: boolean;
}

/**
 * Stores a tick, and says so with an undo, which stores the opposite and has no answer of its own.
 */
export const tickChange = ({ answer, collection, fieldOf, id, isTicked }: Tickable): OwnerChange => {
  /**
   * Stores one of the two.
   */
  const stored = (ticked: boolean, answers: Pick<OwnerChange, 'answer' | 'undo'>): OwnerChange => {
    return {
      ...answers,
      collection,
      fieldsAt: (changedAt) => {
        return Struct.assign(fieldOf(ticked), {
          changedAt,
        });
      },
      id,
    };
  };

  const undo = stored(!isTicked, {
    answer: Option.none(),
    undo: Option.none(),
  });

  return stored(isTicked, {
    answer: Option.some(answer),
    undo: Option.some(undo),
  });
};
