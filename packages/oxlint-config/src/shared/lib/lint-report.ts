import { Array, Effect, Function, Option, pipe, Predicate, Record, Result, Schema, String, Tuple } from 'effect';

import { type Diagnostic, DiagnosticSchema } from './lint-diagnostic.ts';
import { LintRunFailed } from './lint-run-failures.ts';

/**
 * The part of Oxlint's JSON report that `lint-rule` reads: each diagnostic's rule, message, file and positions.
 */
const ReportSchema = Schema.fromJsonString(
  Schema.Struct({
    diagnostics: Schema.Array(DiagnosticSchema),
  }),
);

/**
 * Reads the report a lint run printed.
 */
export const decodeReport = Schema.decodeEffect(ReportSchema);

/**
 * Where a diagnostic is, `line:column` of its first label.
 */
const positionOf = (labels: Diagnostic['labels']): string => {
  return pipe(
    Array.head(labels),
    Option.map(({ span }) => {
      return `${span.line}:${span.column}`;
    }),
    Option.getOrElse(Function.constant('1:1')),
  );
};

/**
 * A diagnostic as one line: `<folder>/<file>:<line>:<column> <message>`, where `folder` is the package's folder from
 * the repository root, so the path opens in an editor, `git` or a lint run as it stands. The path reads with `/` on
 * every platform, since a report written on Windows separates with `\`.
 */
const lineOf = (folder: string, diagnostic: Diagnostic): string => {
  return `${pipe(`${folder}/${diagnostic.filename}`, String.replaceAll('\\', '/'))}:${positionOf(diagnostic.labels)} ${diagnostic.message}`;
};

/**
 * The lines of the diagnostics that a rule reported, one each, where `code` is the rule as the report reads it
 * (`house(no-throw)`).
 */
export const hitsOf = (folder: string, diagnostics: readonly Diagnostic[], code: string): readonly string[] => {
  return Array.filterMap(diagnostics, (diagnostic) => {
    if (diagnostic.code !== code) {
      return Result.failVoid;
    }

    return Result.succeed(lineOf(folder, diagnostic));
  });
};

/**
 * The diagnostics with no rule. Oxlint reports a file it cannot parse this way (`oxlint --format json` on a syntax
 * error writes the diagnostic with no `code` and nothing else that marks it), whatever rule the run asked for, and the
 * file's reports of any rule are missing.
 */
export const withoutRule = (diagnostics: readonly Diagnostic[]): readonly Diagnostic[] => {
  return Array.filter(diagnostics, (diagnostic) => {
    return Predicate.isUndefined(diagnostic.code);
  });
};

/**
 * The lines of the diagnostics with no rule, usually parse errors, which `withoutRule` selects.
 */
export const parseErrorsOf = (folder: string, unruled: readonly Diagnostic[]): readonly string[] => {
  return Array.map(unruled, (diagnostic) => {
    return lineOf(folder, diagnostic);
  });
};

/**
 * The message of a failed lint run of a package, with what went wrong after the prefix
 * `The lint run of <package> failed:`.
 */
export const lintRunMessage = (name: string, detail: string): string => {
  return `The lint run of ${name} failed: ${detail}`;
};

/**
 * The package a lint report comes from: its package name, which a failure names, and its folder from the repository
 * root, which each report line starts with.
 */
export interface ReportedPackage {
  readonly folder: string;
  readonly name: string;
}

/**
 * The lines each rule reported in the report a lint run printed, by the rule's code (`house(no-throw)`). A report that
 * does not decode fails the run with the decoding error as its cause, and so does one with a diagnostic without a rule
 * (usually a parse error), which leaves its file's reports of the rule missing; the failure's message names the file
 * and the message of each, and its `diagnostics` are the diagnostics themselves.
 */
export const readHits = Effect.fn('readHits')(function* ({ folder, name }: ReportedPackage, output: string, codes: readonly string[]) {
  const report = yield* Effect.mapError(decodeReport(output), (cause) => {
    return LintRunFailed.make({
      cause,
      message: lintRunMessage(name, `its report did not decode; standard output:\n${output}`),
    });
  });

  const unruled = withoutRule(report.diagnostics);

  if (Array.isReadonlyArrayNonEmpty(unruled)) {
    return yield* LintRunFailed.make({
      diagnostics: unruled,
      message: lintRunMessage(name, `Oxlint reported a diagnostic without a rule (usually a parse error), so the reports of the rule are incomplete:\n${Array.join(parseErrorsOf(folder, unruled), '\n')}`),
    });
  }

  return Record.fromEntries(
    Array.map(codes, (code) => {
      return Tuple.make(code, hitsOf(folder, report.diagnostics, code));
    }),
  );
});
