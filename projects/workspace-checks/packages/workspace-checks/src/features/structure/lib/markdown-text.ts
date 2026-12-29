import { Array, Function, Option, pipe, String } from 'effect';

/**
 * A line of a Markdown file outside its code, with its number from 1.
 */
export interface TextLine {
  readonly line: number;
  readonly text: string;
}

/**
 * The line that opens or closes a fenced code block: up to three spaces, then three or more backticks or tildes.
 */
const FENCE = /^ {0,3}(?<marker>`{3,}|~{3,})/u;

/**
 * An inline code span: a run of backticks up to the next run of the same length.
 */
const CODE_SPAN = /(?<!`)(?<ticks>`+)(?!`).*?(?<!`)\k<ticks>(?!`)/gu;

/**
 * The marker of the fence a line opens or closes, if it is one.
 */
const fenceMarker = (line: string): Option.Option<string> => {
  return pipe(
    line,
    String.match(FENCE),
    Option.flatMapNullishOr((match) => {
      return match.groups?.marker;
    }),
  );
};

/**
 * Whether a marker closes the block another opened: the same character, at least as many times.
 */
const closes = (found: string, opened: string): boolean => {
  return pipe(found, String.startsWith(pipe(opened, String.charAt(0), Option.getOrElse(Function.constant(''))))) && found.length >= opened.length;
};

/**
 * The code block fence open after one more line and the text the line holds: a fence line opens or closes a code
 * block, a line inside one holds no text, and any other line holds its own without its inline code.
 */
const step = (fence: Option.Option<string>, line: string, index: number): readonly [Option.Option<string>, readonly TextLine[]] => {
  const marker = fenceMarker(line);

  if (Option.isSome(fence)) {
    return [
      Option.filter(fence, (opened) => {
        return !Option.exists(marker, (found) => {
          return closes(found, opened);
        });
      }),
      [],
    ];
  }

  if (Option.isSome(marker)) {
    return [marker, []];
  }

  const text = {
    line: index + 1,
    text: pipe(line, String.replaceAll(CODE_SPAN, '')),
  };

  return [fence, [text]];
};

/**
 * The lines of a Markdown text, leaving out fenced code blocks and inline code.
 */
export const textLines = (text: string): readonly TextLine[] => {
  const [, lines] = Array.mapAccum(String.split(text, '\n'), Option.none<string>(), step);

  return Array.flatten(lines);
};
