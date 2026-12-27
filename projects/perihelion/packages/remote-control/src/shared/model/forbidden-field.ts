import { Schema } from 'effect';

/**
 * What a form says of a field it does not have and another form does.
 */
export const NO_SUCH_FIELD = 'Expected no such field';

/**
 * A field that a form of a choice does not have and another form does. The form names it, so that a value with the
 * fields of both is a type error as well as refused. It stands before the form's own fields: decoding stops at a form's
 * first refusal, so a value of the other form is refused for this field, and not for one of the form's it misses. Only
 * a field that no form has is refused before it.
 */
export const Forbidden = Schema.Never.annotate({
  message: NO_SUCH_FIELD,
}).pipe(Schema.optionalKey);
