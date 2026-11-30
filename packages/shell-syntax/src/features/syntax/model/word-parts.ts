import { Schema } from 'effect';

import { Span } from '#src/features/syntax/model/span.ts';

/**
 * Unquoted text of a word, outside any expansion: `git`, `--force`, `a=b`.
 */
export class Literal extends Schema.TaggedClass<
  Literal,
  {
    readonly brand: unique symbol;
  }
>()('Literal', {
  span: Span,
  text: Schema.String,
}) {}

/**
 * A character a backslash quotes, outside single quotes: `\|` is the text `|`, never a pipe.
 */
export class Escaped extends Schema.TaggedClass<
  Escaped,
  {
    readonly brand: unique symbol;
  }
>()('Escaped', {
  span: Span,
  text: Schema.String,
}) {}

/**
 * Text in single quotes, which the shell reads as it is.
 */
export class SingleQuoted extends Schema.TaggedClass<
  SingleQuoted,
  {
    readonly brand: unique symbol;
  }
>()('SingleQuoted', {
  span: Span,
  text: Schema.String,
}) {}

/**
 * Text in ANSI-C quotes (`$'…'`), with its escapes (`\n`, `\x41`, `\'`) decoded.
 */
export class AnsiCQuoted extends Schema.TaggedClass<
  AnsiCQuoted,
  {
    readonly brand: unique symbol;
  }
>()('AnsiCQuoted', {
  span: Span,
  text: Schema.String,
}) {}

/**
 * A parameter expansion (`$HOME`, `${HOME}`, `${name:-default}`, `$1`, `$?`): the variable it reads, and its source
 * text.
 */
export class Parameter extends Schema.TaggedClass<
  Parameter,
  {
    readonly brand: unique symbol;
  }
>()('Parameter', {
  name: Schema.String,
  span: Span,
  text: Schema.String,
}) {}

/**
 * An arithmetic expansion (`$((1 + 2))`), kept as its source text.
 */
export class Arithmetic extends Schema.TaggedClass<
  Arithmetic,
  {
    readonly brand: unique symbol;
  }
>()('Arithmetic', {
  span: Span,
  text: Schema.String,
}) {}
