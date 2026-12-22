import { Schema } from 'effect';

import { Span } from '#src/features/syntax/model/span.ts';
import { Script } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * Where and why the parser could not read the text as a shell would: an unterminated quote, a `)` with no `(`, an `if`
 * without its `fi`.
 */
export class SyntaxFailure extends Schema.TaggedClass<
  SyntaxFailure,
  {
    readonly brand: unique symbol;
  }
>()('SyntaxFailure', {
  message: Schema.String,
  span: Span,
}) {}

/**
 * Text the parser read completely: its script and the text itself.
 */
export class Parsed extends Schema.TaggedClass<
  Parsed,
  {
    readonly brand: unique symbol;
  }
>()('Parsed', {
  script: Script,
  source: Schema.String,
}) {}

/**
 * Why a parse stopped before the end of its text, on an error thrown while the parser ran: a `limit` of the engine the
 * text exceeds (`engineLimit`), or any other error, which is a `defect` of the parser. `problem` names the error.
 */
export class ParseStop extends Schema.TaggedClass<
  ParseStop,
  {
    readonly brand: unique symbol;
  }
>()('ParseStop', {
  kind: Schema.Literals(['defect', 'limit']),
  problem: Schema.String,
}) {}

/**
 * Text the parser could not read completely: what it recovered, the raw text, so that a caller can fall back to it and
 * say so, and why. One whose parse stopped (`stop`) recovered nothing: its script is empty whatever the text runs,
 * where one with an unread quote or an `if` without `fi` holds every command the parser came to.
 */
export class Partial extends Schema.TaggedClass<
  Partial,
  {
    readonly brand: unique symbol;
  }
>()('Partial', {
  failures: Schema.NonEmptyArray(SyntaxFailure),
  script: Script,
  source: Schema.String,
  stop: Schema.OptionFromNullOr(ParseStop),
}) {}

/**
 * What parsing a text gives: `Parsed`, or `Partial` when it could not be read completely.
 */
export const ParseResult = Schema.Union([Parsed, Partial]);

/**
 * What parsing a text gives.
 */
export type ParseResult = typeof ParseResult.Type;
