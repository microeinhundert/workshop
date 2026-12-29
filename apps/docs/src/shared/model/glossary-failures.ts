import { Schema } from 'effect';

/**
 * A project's `GLOSSARY.md` says something of a term the docs cannot read, which the message names with the fix.
 */
export class GlossaryUnreadable extends Schema.TaggedError<
  GlossaryUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('GlossaryUnreadable', {
  message: Schema.String,
}) {}
