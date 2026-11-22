import { Schema } from 'effect';

/**
 * Longest listing cursor accepted, rejecting oversized values before they reach storage listing.
 */
const MAX_CURSOR_LENGTH = 4096;

/**
 * The cursor of a listing page: opaque text a client passes back to continue the listing after the page that
 * issued it. A cursor is never empty nor longer than any cursor storage issues.
 */
export const ListingCursorSchema = Schema.NonEmptyString.check(Schema.isMaxLength(MAX_CURSOR_LENGTH)).pipe(Schema.brand('ListingCursor'));

/**
 * The cursor of a listing page, opaque to clients.
 */
export type ListingCursor = typeof ListingCursorSchema.Type;
