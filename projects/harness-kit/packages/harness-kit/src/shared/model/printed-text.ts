import { Array, Function, Option, Order, pipe, Predicate, Result, String } from 'effect';

/**
 * The characters that print nothing themselves and change what is around them: control characters, those that turn the
 * direction of a text or join and hide parts of it, and the separators of lines and paragraphs.
 */
const UNPRINTED = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;

/**
 * What ends a line, for a terminal or a reader of Markdown.
 */
const LINE_END = /\r\n|[\n\v\f\r\u0085\u2028\u2029]/u;

/**
 * The first 500 characters of a text: enough for the command git was asked and what it said, and little enough for a
 * reason an agent reads whole.
 */
const BOUND = /^.{0,500}/su;

/**
 * What stands for the rest of a text that was cut.
 */
const CUT_MARK = ' […]';

/**
 * A run of backticks.
 */
const BACKTICKS = /`+/gu;

/**
 * A text that came from outside the kit (a path from the forge, what a command printed), without the characters that
 * would act on what shows it instead of being shown.
 */
export const printableText = (text: string) => {
  return pipe(text, String.replaceAll(UNPRINTED, ''));
};

/**
 * What a command printed as one line for an agent to read: its first line that says something, printable
 * ({@link printableText}) and cut to a fixed length, with a mark where anything was left out. No more of it reaches the
 * agent, so what a command prints can neither fill the context nor add a line that reads as the kit's own.
 */
export const printedLine = (text: string) => {
  const said = pipe(
    text,
    String.split(LINE_END),
    Array.filterMap((line) => {
      return pipe(line, printableText, String.trim, Result.liftPredicate(String.isNonEmpty, Function.constVoid));
    }),
  );

  const line = Option.getOrElse(Array.head(said), Function.constant(''));

  const bounded = pipe(
    line,
    String.match(BOUND),
    Option.match({
      onNone: Function.constant(''),
      onSome: ([start]) => {
        return start;
      },
    }),
  );

  if (Predicate.isTupleOfAtLeast(said, 2) || bounded !== line) {
    return String.concat(bounded, CUT_MARK);
  }

  return bounded;
};

/**
 * A name as a Markdown code span: between more backticks than it has in a row, so that none of its own ends the span,
 * and away from them by a space where it starts or ends with one. Its characters that print nothing are left out.
 */
export const codeSpan = (name: string) => {
  const shown = printableText(name);

  const longest = pipe(
    String.matchAll(shown, BACKTICKS),
    Array.fromIterable,
    Array.map(([run]) => {
      return run.length;
    }),
    Array.reduce(0, Order.max(Order.Number)),
  );

  const fence = String.repeat('`', longest + 1);
  const touchesFence = pipe(shown, String.startsWith('`')) || pipe(shown, String.endsWith('`'));

  return Array.join([fence, shown, fence], touchesFence ? ' ' : '');
};
