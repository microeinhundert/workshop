import { Array, Number, Option, Order, pipe, Schema, SchemaTransformation, String, Tuple } from 'effect';

/**
 * What clang-tidy found at one place of the project's C++: the file (relative to the project where it lies in it), the
 * line and column, the check that found it and its message.
 */
export interface LintFinding {
  readonly check: string;
  readonly column: number;
  readonly file: string;
  readonly line: number;
  readonly message: string;
}

/**
 * What a run of clang-tidy over one translation unit found.
 */
export interface UnitFindings {
  readonly file: string;
  readonly findings: readonly LintFinding[];
}

/**
 * A line in which clang-tidy reports a finding, `<file>:<line>:<column>: <warning|error>: <message> [<check>]`; a
 * `note:` line, which explains the finding above it, and the excerpt of the source below it do not decode.
 */
const FindingLine = Schema.String.pipe(
  Schema.decodeTo(Schema.TemplateLiteralParser([Schema.String, ':', Schema.Int, ':', Schema.Int, ': ', Schema.Literals(['warning', 'error']), ': ', Schema.String, ' [', Schema.String, ']']), SchemaTransformation.passthroughSupertype()),
);

/**
 * Reads a line as a finding line, none where it is not one.
 */
const decodeFindingLine = Schema.decodeOption(FindingLine);

/**
 * A note of a macro's expansion, naming the file that defines the macro (relative to the engine's `Engine/Source` for
 * the engine's macros): below a finding and before any other note it places the finding inside that expansion, and
 * further down it places a step of the finding's explanation.
 */
const MacroNoteLine = Schema.String.pipe(Schema.decodeTo(Schema.TemplateLiteralParser([Schema.String, ':', Schema.Int, ':', Schema.Int, ": note: expanded from macro '", Schema.String]), SchemaTransformation.passthroughSupertype()));

/**
 * Reads a line as a note of a macro's expansion, none where it is not one.
 */
const decodeMacroNoteLine = Schema.decodeOption(MacroNoteLine);

/**
 * A line that notes anything of a place of its own, a macro's expansion included; a line of the expansion that names no
 * place (`note: (skipping 2 expansions in backtrace; …)`) is none.
 */
const NoteLine = Schema.TemplateLiteral([Schema.String, ':', Schema.Int, ':', Schema.Int, ': note: ', Schema.String]);

/**
 * Whether a line is a note.
 */
const isNoteLine = Schema.is(NoteLine);

/**
 * The checks that read the arguments of the engine's assertion macros by design (`check(Count++)`), whose findings
 * stay though they lie inside an engine macro's expansion.
 */
const MACRO_ARGUMENT_CHECKS = ['bugprone-assert-side-effect'];

/**
 * A finding read so far, whether a note of its own placed it inside a macro the project did not write, and whether the
 * notes have gone on to explain it (the steps of a path, the parts of a function's complexity), after which a macro's
 * note places the step above it and says nothing of where the finding lies.
 */
interface FindingRead {
  readonly finding: LintFinding;
  readonly isExplained: boolean;
  readonly isInForeignMacro: boolean;
}

/**
 * The folder of the project's own C++, as a finding's file relative to the project starts.
 */
const PROJECT_SOURCE = 'Source/';

/**
 * A file as a finding names it: relative to the project where it lies below the project's folder, absolute otherwise.
 */
const projectFile = (file: string, root: string) => {
  const prefix = `${root}/`;

  if (!String.startsWith(file, prefix)) {
    return file;
  }

  return String.slice(file, prefix.length);
};

/**
 * The finding a line of clang-tidy's output reports, none for a line that reports none.
 */
const findingOf = (line: string, root: string) => {
  return Option.map(decodeFindingLine(line), (parts): LintFinding => {
    return {
      check: Tuple.get(parts, 10),
      column: Tuple.get(parts, 4),
      file: projectFile(Tuple.get(parts, 0), root),
      line: Tuple.get(parts, 2),
      message: Tuple.get(parts, 8),
    };
  });
};

/**
 * A finding read once one more line below it is read: a note of a macro's expansion that comes before any other note
 * says where the finding lies, and marks it where the macro is defined outside the project's `Source/`, by the engine
 * or in a header the reflection tool generated; any other note begins to explain the finding, and a line that is no
 * note changes nothing.
 */
const readNote = (read: FindingRead, line: string, root: string): FindingRead => {
  if (read.isExplained || !isNoteLine(line)) {
    return read;
  }

  return Option.match(decodeMacroNoteLine(line), {
    onNone: () => {
      return {
        ...read,
        isExplained: true,
      };
    },
    onSome: ([file]) => {
      return {
        ...read,
        isInForeignMacro: read.isInForeignMacro || !String.startsWith(file, `${root}/${PROJECT_SOURCE}`),
      };
    },
  });
};

/**
 * The findings read once one more line of clang-tidy's output is read: a finding line adds a finding, and any other
 * line is read as what it may note of the last one.
 */
const readLine = (root: string) => {
  return (read: readonly FindingRead[], line: string): readonly FindingRead[] => {
    const found = findingOf(line, root);

    if (Option.isSome(found)) {
      return Array.append(read, {
        finding: found.value,
        isExplained: false,
        isInForeignMacro: false,
      });
    }

    if (!Array.isReadonlyArrayNonEmpty(read)) {
      return read;
    }

    return Array.modifyLastNonEmpty(read, (last) => {
      return readNote(last, line, root);
    });
  };
};

/**
 * Whether a finding lies in the project's own C++, below its `Source/`: the static analyzer also reports in an engine
 * header that a path from the project's code reached, past the header filter.
 */
const isInProjectSource = ({ file }: LintFinding) => {
  return String.startsWith(file, PROJECT_SOURCE);
};

/**
 * Whether a finding read lies in code the project wrote: not inside a macro of the engine's or the reflection tool's
 * (the constructor `GENERATED_BODY` declares, the negation `check` puts before its condition), unless its check reads
 * such a macro's arguments by design. A name the project hands to such a macro (the class of a `BEGIN_DEFINE_SPEC`) is
 * the project's own: clang-tidy places its finding at the name and notes no expansion below it. Where such a note does
 * follow a finding directly, the finding counts as inside the macro, whatever its line hands to it.
 */
const isOutsideForeignMacro = ({ finding, isInForeignMacro }: FindingRead) => {
  return !isInForeignMacro || Array.contains(MACRO_ARGUMENT_CHECKS, finding.check);
};

/**
 * The finding the lint reports of a finding read: none where it lies outside the project's `Source/` or inside a macro
 * the project did not write.
 */
const reportedFinding = (read: FindingRead) => {
  return Option.liftPredicate(read.finding, (finding) => {
    return isInProjectSource(finding) && isOutsideForeignMacro(read);
  });
};

/**
 * Every finding clang-tidy printed in the C++ below the `Source/` of the project at the given folder, in the order
 * printed, but those inside a macro the project did not write.
 */
export const findingsIn = (output: string, root: string) => {
  return pipe(
    String.split(output, '\n'),
    Array.reduce<readonly FindingRead[], string>([], readLine(root)),
    Array.flatMap((read) => {
      return Option.toArray(reportedFinding(read));
    }),
  );
};

/**
 * Whether a finding is an error of the compiler, at which clang-tidy stops reading the translation unit or reads on
 * with a hole in it.
 */
export const isCompileError = ({ check }: LintFinding) => {
  return check === 'clang-diagnostic-error';
};

/**
 * A finding as the lint prints it, one line: `<file>:<line>:<column> <check> <message>`.
 */
export const printedFinding = ({ check, column, file, line, message }: LintFinding) => {
  return `${file}:${line}:${column} ${check} ${message}`;
};

/**
 * How many of the last lines clang-tidy printed a failure quotes: enough for the end of a crash's stack dump or of the
 * errors that stopped it.
 */
const TAIL_LINES = 20;

/**
 * The last lines of what clang-tidy printed, which a failure quotes; empty where it printed nothing.
 */
export const outputTail = (output: string) => {
  return pipe(output, String.trimEnd, String.split('\n'), Array.takeRight(TAIL_LINES), Array.join('\n'));
};

/**
 * Findings in the order of their place: by file, then line, then column, then check.
 */
const FINDING_ORDER = Order.combineAll<LintFinding>([
  Order.mapInput(String.Order, ({ file }: LintFinding) => {
    return file;
  }),
  Order.mapInput(Number.Order, ({ line }: LintFinding) => {
    return line;
  }),
  Order.mapInput(Number.Order, ({ column }: LintFinding) => {
    return column;
  }),
  Order.mapInput(String.Order, ({ check }: LintFinding) => {
    return check;
  }),
]);

/**
 * The findings in the order of their place, each once: a header's finding is reported by every translation unit that
 * includes it.
 */
export const sortedFindings = (findings: readonly LintFinding[]) => {
  return pipe(
    findings,
    Array.dedupeWith((first, second) => {
      return printedFinding(first) === printedFinding(second);
    }),
    Array.sort(FINDING_ORDER),
  );
};
