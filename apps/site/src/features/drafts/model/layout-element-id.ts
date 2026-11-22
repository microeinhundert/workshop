import { Schema } from 'effect';

/**
 * Element ids are lowercase words ending in a numeric suffix such as `jacket_1`.
 */
const ELEMENT_ID_PATTERN = /^[a-z][a-z0-9_]*_[0-9]+$/u;

/**
 * The id of one element of a composition's layout, such as `jacket_1`, which the prompt cites as `<jacket_1>`: a
 * lowercase word ending in a numeric suffix. Its uniqueness within the layout, and that it is no image tag, are rules
 * of the layout.
 */
export const LayoutElementIdSchema = Schema.String.check(
  Schema.isPattern(ELEMENT_ID_PATTERN, {
    message: 'Use unique lowercase element IDs ending in _1, _2, etc.',
  }),
).pipe(Schema.brand('LayoutElementId'));

/**
 * The id of one element of a composition's layout, such as `jacket_1`.
 */
export type LayoutElementId = typeof LayoutElementIdSchema.Type;
