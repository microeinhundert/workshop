import { Schema } from 'effect';

/**
 * The id of one element of a composition's layout, such as `jacket_1`, which the prompt cites as `<jacket_1>`. Its
 * form and uniqueness within the layout are domain rules the layout checks with their own messages.
 */
export const LayoutElementIdSchema = Schema.String.pipe(Schema.brand('LayoutElementId'));

/**
 * The id of one element of a composition's layout, such as `jacket_1`.
 */
export type LayoutElementId = typeof LayoutElementIdSchema.Type;
