import { Schema } from 'effect';

import { Amount, Profile } from '#src/features/profiles/model/profile.ts';

/**
 * A profile key is local to the authenticated caller.
 */
export const ReadProfile = Schema.Struct({
  id: Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_-]{1,80}$/u)).pipe(Schema.brand('ProfileId')),
});

/**
 * The revision observed when the user confirmed the change.
 */
const Revision = Schema.Struct({
  ...ReadProfile.fields,
  revision: Schema.NonEmptyString,
});

/**
 * A complete replacement requires permission to retain the references.
 */
export const SaveProfile = Schema.Struct({
  ...Revision.fields,
  consent: Schema.Literal(true),
  profile: Profile,
});

/**
 * Deletion removes the profile and all its shoots together.
 */
export const DeleteProfile = Schema.Struct({
  ...Revision.fields,
  confirm: Schema.Literal(true),
});

/**
 * The cost of the next generation, including any outstanding spend from earlier rounds.
 */
export const Quote = Schema.Struct({
  ...ReadProfile.fields,
  balance: Amount,
  count: Schema.Literals([1, 2, 4]),
  round: Schema.Literals([0, 1, 2]),
  spent: Amount,
  unitCost: Schema.Finite.check(Schema.isGreaterThan(0)),
});

/**
 * The limit applies to the whole shoot while the live balance covers only the next call.
 */
export const quote = (limit: number, request: typeof Quote.Type) => {
  const cost = request.unitCost * request.count;

  return {
    cost,
    remaining: limit - request.spent,
    withinLimit: cost + request.spent <= limit && cost <= request.balance,
  };
};
