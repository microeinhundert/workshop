import { Array, Function, Option, Order, pipe, Predicate, Result, String } from 'effect';
import { CommandLine } from 'effect/process';

/**
 * The characters that do not arrive where they are printed, or act on what shows them: control characters, those of no
 * width or that turn the direction of a text (Unicode's format characters, but the two joiners, which a word in Persian
 * or an emoji of several needs), the separators of lines and paragraphs, and half a surrogate pair, which no text a
 * process writes holds.
 */
const LOST = /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]|(?![\u200C\u200D])\p{Cf}/gu;

/**
 * Those of {@link LOST} that a text of several lines may not hold either: all but a tab and what ends a line, a line
 * feed alone or after a carriage return, as GitHub writes the text of an issue.
 */
const LOST_FROM_LINES = /(?!\r\n|[\t\n])(?:[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]|(?![\u200C\u200D])\p{Cf})/gu;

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
 * What a command printed as one line for an agent to read: its first line that says something, without the characters
 * that do not arrive ({@link LOST}, which color its output) and cut to a fixed length, with a mark where a line or the
 * rest of one was left out. No more of it reaches the agent, so what a command prints can neither fill the context nor
 * add a line that reads as the kit's own.
 */
export const printedLine = (text: string) => {
  const said = pipe(
    text,
    String.split(LINE_END),
    Array.filterMap((line) => {
      return pipe(line, String.replaceAll(LOST, ''), String.trim, Result.liftPredicate(String.isNonEmpty, Function.constVoid));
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
 * What a name is said to hold where {@link shellWord} gives none.
 */
export const UNNAMABLE = 'holds characters that cannot be printed, so no command here can name it';

/**
 * Whether every character of a name arrives where it is printed: none of the {@link LOST} ones is in it.
 */
export const isPrintableName = (name: string) => {
  return pipe(name, String.search(LOST), Option.isNone);
};

/**
 * A `=` that follows another character of its word.
 */
const LATER_EQUALS = /(?<=.)=/gsu;

/**
 * An argument in the quotes it needs. `CommandLine.quote` quotes every word with a `=`, but behind a command's program
 * a shell reads no assignment, so a `=` alone is no reason for quotes; only zsh takes one that starts a word for more,
 * the path of the program named behind it.
 */
const quotedArgument = (word: string) => {
  const rest = pipe(word, String.replaceAll(LATER_EQUALS, ''));

  if (Option.contains(Result.getSuccess(CommandLine.quote(rest)), rest)) {
    return Option.some(word);
  }

  return Result.getSuccess(CommandLine.quote(word));
};

/**
 * A name the kit did not write (a branch, a remote, a path) as one argument of a command it prints for an agent or a
 * person to run: in single quotes for a POSIX shell where a character of it is syntax, bare otherwise, as
 * `--max-warnings=0` is. None where a character of it would not arrive ({@link isPrintableName}), since the name
 * without it, or with an escape in its place, may be another branch or path: the message then says what to do without
 * the name ({@link UNNAMABLE}). The first word of a command is a {@link shellProgram}.
 */
export const shellWord = (name: string) => {
  return pipe(Option.liftPredicate(name, isPrintableName), Option.flatMap(quotedArgument));
};

/**
 * A program the kit did not write as the first word of a command it prints, where a shell reads more into a word than
 * behind it ({@link shellWord}): one that assigns a variable (`MODE=strict`) or opens a construct (`time`) stands in
 * quotes too.
 */
export const shellProgram = (name: string) => {
  return pipe(
    Option.liftPredicate(name, isPrintableName),
    Option.flatMap((printable) => {
      return Result.getSuccess(CommandLine.join([printable]));
    }),
  );
};

/**
 * Whether a name means nothing to a shell wherever it stands, inside double quotes too, nor to a command that takes
 * it: letters and digits of any script and `.`, `_`, `/`, `@`, `+`, `,`, `%`, `:` and `-`, no dash or plus first, which
 * open an option or a forced push, and not `@` alone, which git reads as `HEAD`. A template a configuration wrote takes
 * no other name in place of a placeholder, since the kit cannot tell how the template uses it.
 */
export const isInertName = (name: string) => {
  return /^(?![+-]|@$)[\p{L}\p{N}._/@+,%:-]+$/u.test(name);
};

/**
 * A text as a Markdown code span, as it is: between more backticks than it has in a row, so that none of its own ends
 * the span, and away from them by a space where it starts or ends with one. For a command, whose words are printable
 * already ({@link shellWord}) and whose every character counts.
 */
export const commandSpan = (shown: string) => {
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

/**
 * A name as a sentence shows it, for a reader and not to be run: a character of it that would not arrive
 * ({@link LOST}), a line feed too, stands as `�`, so the name stays on its line and is not taken for the one without
 * it.
 */
export const shownName = (name: string) => {
  return pipe(name, String.replaceAll(LOST, '\uFFFD'));
};

/**
 * The words of a command as a message shows them, the program first: each as a shell takes it ({@link shellProgram},
 * {@link shellWord}), one with a character that would not arrive as a sentence shows it ({@link shownName}).
 */
export const shownWords = (words: readonly string[]) => {
  return Array.map(words, (word, index) => {
    return Option.getOrElse(index === 0 ? shellProgram(word) : shellWord(word), () => {
      return shownName(word);
    });
  });
};

/**
 * A text of several lines from outside the kit (what a command, the forge or the tracker wrote) as a message shows it:
 * its line ends and tabs stay, every other character that would not arrive ({@link LOST_FROM_LINES}) stands as `�`.
 */
export const shownLines = (text: string) => {
  return pipe(text, String.replaceAll(LOST_FROM_LINES, '\uFFFD'));
};

/**
 * A name as a sentence shows it ({@link shownName}), as a Markdown code span ({@link commandSpan}).
 */
export const codeSpan = (name: string) => {
  return commandSpan(shownName(name));
};
