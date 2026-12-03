import { Schema, SchemaTransformation } from 'effect';

/**
 * A whole number of at least 0 written as decimal digits only. `Schema.FiniteFromString` reads its text as `Number()`
 * does, so blank text decodes as 0 and `0x1F` or `1e3` as numbers too; a record, a PID or an exit code the kit wrote
 * itself is digits and nothing else.
 */
export const DigitsNumberSchema = Schema.String.check(Schema.isPattern(/^\d+$/u)).pipe(Schema.decodeTo(Schema.Finite.check(Schema.isInt()), SchemaTransformation.numberFromString));
