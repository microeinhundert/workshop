import { Array, Option, Predicate, String } from 'effect';

import { limitOutput, type OutputLimits, showAll } from '#src/features/scoped-check/model/output-limit.ts';
import { codeSpan, shownLines } from '#src/shared/model/printed-text.ts';

/**
 * How a formatter ended: its exit code and everything it wrote.
 */
export interface FormatterEnd {
  readonly exitCode: number;
  readonly output: string;
}

/**
 * A formatter that ended with an exit code other than 0, as on a file it cannot parse.
 */
export interface FormatRefusal extends FormatterEnd {
  /**
   * The file it ran on, relative to the folder it lies in.
   */
  readonly file: string;
  readonly program: string;
}

/**
 * How much of a formatter's output the agent is shown: it names what the formatter
 * could not read in its first lines, and the edit needs no more to be corrected.
 */
const REFUSAL_LIMITS: OutputLimits = {
  maxLineChars: 300,
  maxLines: 10,
};

/**
 * How many refusals of one call are told with the formatter's output; a
 * `Bash` call may write many files a formatter refuses for the same reason.
 */
const SHOWN_REFUSALS = 3;

/**
 * What a formatter wrote, shortened, as the end of the note on its refusal.
 */
const outputText = ({ output, program }: FormatRefusal) => {
  if (String.isEmpty(String.trim(output))) {
    return `${program} wrote nothing.`;
  }

  const { lines } = limitOutput(shownLines(output), showAll, REFUSAL_LIMITS);

  return `What ${program} wrote:\n\n${Array.join(lines, '\n')}`;
};

/**
 * What the agent reads of one refusal. A formatter may exit so after it formatted the file, as RuboCop does with an
 * offense left that it cannot correct, so the note does not say that the file was left alone.
 */
const refusalNote = (refusal: FormatRefusal) => {
  return `format-on-edit: ${refusal.program} exited with code ${refusal.exitCode} on ${codeSpan(refusal.file)}, so the file may not be formatted. The edit stands. ${outputText(refusal)}`;
};

/**
 * What the agent reads of the refusals told without the formatter's output; none where there are none.
 */
const furtherNote = (refusals: readonly FormatRefusal[]) => {
  return Option.map(Option.liftPredicate(refusals, Array.isReadonlyArrayNonEmpty), (further) => {
    const files = Array.map(further, ({ file }) => {
      return codeSpan(file);
    });

    const count = Predicate.isTupleOf(files, 1) ? '1 more file' : `${files.length} more files`;

    return `format-on-edit: ${count} may not be formatted either: ${Array.join(files, ', ')}.`;
  });
};

/**
 * What the agent reads of the files formatters refused in one call: the first
 * ones each with the first lines the formatter wrote, the rest by name.
 */
export const refusalNotes = (refusals: readonly FormatRefusal[]) => {
  const [told, further] = Array.splitAt(refusals, SHOWN_REFUSALS);

  return [...Array.map(told, refusalNote), ...Option.toArray(furtherNote(further))];
};
