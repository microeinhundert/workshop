import { Schema, SchemaTransformation } from 'effect';

/**
 * A whole number of at least 0 written as decimal digits only. `Number.parse` and `Schema.FiniteFromString` read their
 * text as `Number()` does, so `0x1F`, `1e3`, `1.` and a number with a space beside it pass there too, and blank text
 * decodes as 0; a record, a process id, a count or a time a program wrote is digits and nothing else. A number too
 * large to be exact is refused.
 */
export const DigitsNumberSchema = Schema.String.check(Schema.isPattern(/^\d+$/u)).pipe(Schema.decodeTo(Schema.Finite.check(Schema.isInt()), SchemaTransformation.numberFromString));
