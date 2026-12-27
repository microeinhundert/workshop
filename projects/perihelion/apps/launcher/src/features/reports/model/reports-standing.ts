import { Data, Function, Schema } from 'effect';

import type { ReportsState } from '#src/features/reports/model/reports-state.ts';

/**
 * What tells one yes from another: random, and new for each yes that follows anything but a yes. The Stage keeps the
 * reports it could not send yet in a folder of this name, so that what it collected under one yes is never sent under
 * another. No report holds it.
 */
export const ConsentIdSchema = Schema.String.check(Schema.isUUID(4)).pipe(Schema.brand('ConsentId'));

/**
 * What tells one yes from another.
 */
export type ConsentId = typeof ConsentIdSchema.Type;

/**
 * What the Launcher goes by: the person's choice, and the id of a yes.
 */
export type ReportsStanding = Data.TaggedEnum<{
  readonly Agreed: {
    readonly consentId: ConsentId;
  };
  readonly Declined: {
    readonly [Key in never]: never;
  };
  /**
   * A no that could not be kept, while a yes from before may still be.
   */
  readonly DeclinedUnkept: {
    readonly [Key in never]: never;
  };
  readonly Unasked: {
    readonly [Key in never]: never;
  };
}>;

/**
 * Constructors, guards and the exhaustive matcher for {@link ReportsStanding}.
 */
export const REPORTS_STANDING = Data.taggedEnum<ReportsStanding>();

/**
 * What the page is told of the choice, which is nothing of the id.
 */
export const stateOf = REPORTS_STANDING.$match({
  Agreed: Function.constant<ReportsState>('agreed'),
  Declined: Function.constant<ReportsState>('declined'),
  DeclinedUnkept: Function.constant<ReportsState>('declinedUnkept'),
  Unasked: Function.constant<ReportsState>('unasked'),
});
