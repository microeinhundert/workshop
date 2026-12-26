import { Schema } from 'effect';

/**
 * A field that a form of a choice does not have and another form does. The form names it, so that a value with the
 * fields of both is a type error as well as refused. It stands before the form's own fields: decoding stops at a form's
 * first refusal, so a value of the other form is then refused for this field, and not for one of the form's it misses.
 */
export const Forbidden = Schema.Never.annotate({
  message: 'Expected no such field',
}).pipe(Schema.optionalKey);
