import { Data } from 'effect';

import type { Span } from '#src/features/syntax/model/span.ts';
import type { Word } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * An operator of the shell.
 */
export type Operator = '&&' | '&' | '&>' | '&>>' | '(' | ')' | ';&' | ';' | ';;&' | ';;' | '<&' | '<' | '<<' | '<<-' | '<<<' | '<>' | '>&' | '>' | '>>' | '>|' | '|&' | '|' | '||';

/**
 * The operators of the shell, longest first so that a prefix never shadows a longer operator.
 */
export const OPERATORS: readonly Operator[] = [';;&', '<<<', '<<-', '&>>', ';;', ';&', '&&', '||', '|&', '<<', '>>', '<&', '>&', '<>', '>|', '&>', ';', '&', '|', '(', ')', '<', '>'];

/**
 * A token of shell text: a word, an operator, the file descriptor number before a redirection (`2` in `2>&1`), a
 * newline, or the end of the text.
 */
export type Token = Data.TaggedEnum<{
  readonly End: {
    readonly span: Span;
  };
  readonly IoNumber: {
    readonly descriptor: number;
    readonly span: Span;
  };
  readonly Newline: {
    readonly span: Span;
  };
  readonly Operator: {
    readonly operator: Operator;
    readonly span: Span;
  };
  readonly Word: {
    readonly span: Span;
    readonly word: Word;
  };
}>;

/**
 * The constructors and matchers of `Token`.
 */
export const Token = Data.taggedEnum<Token>();
