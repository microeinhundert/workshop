import { Array, Option, Record, Schema, Struct } from 'effect';

/**
 * What a picture was taken by: the digest of its recipe with its requests, and that of the stage's sources.
 */
const LedgerEntry = Schema.Struct({
  recipe: Schema.String,
  stage: Schema.String,
});

/**
 * What a picture was taken by.
 */
type LedgerEntry = typeof LedgerEntry.Type;

/**
 * The record of the pictures this package took, by their names.
 */
export const Ledger = Schema.Record(Schema.String, LedgerEntry);

/**
 * The record of the pictures this package took.
 */
export type Ledger = typeof Ledger.Type;

/**
 * Why a picture is due.
 */
type DueReason = 'its recipe or a request changed' | 'never taken by its recipe' | 'the stage changed';

/**
 * Why a picture is due, none where it was taken by its recipe of today on the stage of today.
 */
export const dueReason = (taken: Option.Option<LedgerEntry>, now: LedgerEntry): Option.Option<DueReason> => {
  if (Option.isNone(taken)) {
    return Option.some('never taken by its recipe');
  }

  if (taken.value.recipe !== now.recipe) {
    return Option.some('its recipe or a request changed');
  }

  if (taken.value.stage !== now.stage) {
    return Option.some('the stage changed');
  }

  return Option.none();
};

/**
 * The ledger once the given pictures were taken: without those that have no recipe any more.
 */
export const recorded = (before: Ledger, taken: Ledger, names: readonly string[]): Ledger => {
  return Record.filter(Struct.assign(before, taken), (_, name) => {
    return Array.contains(names, name);
  });
};
