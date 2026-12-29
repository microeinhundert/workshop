// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Function, Option, pipe, type Predicate, Schema, String } from 'effect';

import { countedNoun } from '#src/shared/model/counted-noun.ts';

/**
 * A line a linter printed, as a finding reader takes it.
 */
export interface PrintedLine {
  /**
   * The line after its task prefix, the whole line where it has none.
   */
  readonly body: string;
  /**
   * The prefix a task runner such as turbo writes before each line of a task (`web:lint: `), empty where there is none.
   */
  readonly task: string;
}

/**
 * How a linter that passes says it did not check a file it was given.
 */
interface UncheckedFiles {
  /**
   * Whether a line says so of a file.
   */
  readonly says: Predicate.Predicate<string>;
  /**
   * Why it did not and what to do about it, as the end of a sentence that starts with the linter's command.
   */
  readonly why: string;
}

/**
 * Reads the findings a linter of one finding shape prints, and tells which are the same one, so that the agent reads
 * each of them once.
 */
export interface FindingReader {
  /**
   * Whether a line belongs to the finding above it, such as the source line it points at.
   */
  readonly continues: Predicate.Predicate<string>;
  /**
   * What makes two findings the same one, read from the line a finding starts with; none for any other line.
   */
  readonly identity: (line: PrintedLine) => Option.Option<string>;
  /**
   * What is said after the first line of a finding that stands for the given number of repeats; none where a repeat
   * adds nothing.
   */
  readonly mark: (repeats: number) => Option.Option<string>;
  /**
   * What it does with an output, as the end of a sentence that starts with the name of the finding shape.
   */
  readonly shows: string;
  /**
   * How the linter says that it left a file unchecked where its exit code does not; none for one that always fails
   * then.
   */
  readonly unchecked: Option.Option<UncheckedFiles>;
}

/**
 * The finding shapes a linter names one of in `findings`.
 */
export const FindingReaderNameSchema = Schema.Literals(['clang-tidy', 'tsc']);

/**
 * The name of a finding shape, which is the name of its reader.
 */
export type FindingReaderName = typeof FindingReaderNameSchema.Type;

/**
 * The line a finding of clang-tidy starts with: `file:line:col: severity: message [check]`.
 */
const CLANG_TIDY_FINDING = /^\S.*?:\d+:\d+: (?:error|warning): .+ \[[^\]\s]+\]$/u;

/**
 * A line below it: a source line it shows, which is indented, or a note, which may name a place of its own.
 */
const CLANG_TIDY_CONTINUATION = /^(?:\s+\S|(?:\S.*?:\d+:\d+: )?note: )/u;

/**
 * What clang-tidy says of a source it passes over, its compile database being empty; it exits with 0 all the same, and
 * no option of it changes that.
 */
const CLANG_TIDY_SKIPPED = /^Skipping .+\. Compile command not found\.$/u;

/**
 * An error of the TypeScript compiler, `file(line,col): message`; its message is the last group.
 */
const TSC_FINDING = /^\S.*?\(\d+,\d+\): (.+)$/u;

/**
 * A line that goes on with the message above it, which is indented.
 */
const TSC_CONTINUATION = /^\s+\S/u;

/**
 * The finding shapes by name, each as what reads it: the one place that knows how a linter prints its findings. A
 * linter names its shape with `findings`, and one with none has every line shown.
 */
export const FINDING_READERS = LookupTable.make<FindingReaderName, FindingReader>({
  'clang-tidy': {
    continues: (body) => {
      return CLANG_TIDY_CONTINUATION.test(body);
    },
    // The whole line, its task included: the same relative path in the folders of two tasks is two files. The notes
    // below are not compared, since a finding of a header names in them the unit it was reached from. One invocation
    // repeats a header's finding only where its units include it by different relative paths; several always do.
    identity: ({ body, task }) => {
      return pipe(
        Option.liftPredicate(body, (text) => {
          return CLANG_TIDY_FINDING.test(text);
        }),
        Option.map((text) => {
          return String.concat(task, text);
        }),
      );
    },
    mark: Function.constant(Option.none()),
    shows: 'shows a diagnostic once that several translation units report at one place, with its notes, and takes a run that skipped a source for want of a compile command for a failed one',
    unchecked: Option.some({
      says: (body) => {
        return CLANG_TIDY_SKIPPED.test(body);
      },
      why: 'its compile database has no command for them. Write `compile_commands.json` again, with CMake by `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON`',
    }),
  },
  tsc: {
    continues: (body) => {
      return TSC_CONTINUATION.test(body);
    },
    identity: ({ body }) => {
      return pipe(body, String.match(TSC_FINDING), Option.flatMap(Array.get(1)));
    },
    mark: (repeats) => {
      return Option.some(`[+${countedNoun(repeats, 'more location')}, same message]`);
    },
    shows: 'shows a message once that several places have, with how many more there are',
    unchecked: Option.none(),
  },
});

/**
 * Every finding shape with what it shows once, as part of a sentence of an option's description.
 */
export const FINDING_READERS_TEXT = pipe(
  FINDING_READERS.toEntries(),
  Array.map(([name, { shows }]) => {
    return `\`${name}\` ${shows}`;
  }),
  Array.join('; '),
);
