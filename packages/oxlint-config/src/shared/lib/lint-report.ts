import { Array, Effect, Function, Option, pipe, Predicate, Result, Schema, String } from 'effect';

import { LintRunFailed } from './lint-report-failures.ts';

/**
 * Where a diagnostic points.
 */
const SpanSchema = Schema.Struct({
  column: Schema.Finite,
  line: Schema.Finite,
});

/**
 * The label of a diagnostic: the span it marks.
 */
const LabelSchema = Schema.Struct({
  span: SpanSchema,
});

/**
 * One diagnostic of Oxlint's JSON report: its file, message and positions, and the rule that reported it. A diagnostic
 * no rule raised, a parse error, has no `code` (the key is absent from the report, not `null`).
 */
const DiagnosticSchema = Schema.Struct({
  code: Schema.optionalKey(Schema.String),
  filename: Schema.String,
  labels: Schema.Array(LabelSchema),
  message: Schema.String,
});

/**
 * The part of Oxlint's JSON report that `lint-rule` reads: each diagnostic's rule, message, file and positions.
 */
const ReportSchema = Schema.fromJsonString(
  Schema.Struct({
    diagnostics: Schema.Array(DiagnosticSchema),
  }),
);

/**
 * A diagnostic of Oxlint's JSON report.
 */
export type Diagnostic = typeof DiagnosticSchema.Type;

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
 * A diagnostic as one line: `<package>/<file>:<line>:<column> <message>`. The file reads with `/` on every platform,
 * since a report written on Windows separates with `\`.
 */
const lineOf = (name: string, diagnostic: Diagnostic): string => {
  return `${name}/${pipe(diagnostic.filename, String.replaceAll('\\', '/'))}:${positionOf(diagnostic.labels)} ${diagnostic.message}`;
};

/**
 * The lines of the diagnostics that a rule reported, one each, where `code` is the rule as the report reads it
 * (`studio(no-throw)`).
 */
export const hitsOf = (name: string, diagnostics: readonly Diagnostic[], code: string): readonly string[] => {
  return Array.filterMap(diagnostics, (diagnostic) => {
    if (diagnostic.code !== code) {
      return Result.failVoid;
    }

    return Result.succeed(lineOf(name, diagnostic));
  });
};

/**
 * The diagnostics with no rule. Oxlint reports a file it cannot parse this way (`oxlint --format json` on a syntax
 * error writes the diagnostic with no `code` and nothing else that marks it), whatever rule the run asked for, and the
 * file's reports of any rule are missing.
 */
const withoutRule = (diagnostics: readonly Diagnostic[]): readonly Diagnostic[] => {
  return Array.filter(diagnostics, (diagnostic) => {
    return Predicate.isUndefined(diagnostic.code);
  });
};

/**
 * The lines of the diagnostics with no rule, usually parse errors.
 */
export const parseErrorsOf = (name: string, diagnostics: readonly Diagnostic[]): readonly string[] => {
  return Array.map(withoutRule(diagnostics), (diagnostic) => {
    return lineOf(name, diagnostic);
  });
};

/**
 * The lines the rule reported in the report a lint run printed. A report that does not decode fails the run with the
 * decoding error as its cause, and so does one with a diagnostic without a rule (usually a parse error), which leaves
 * its file's reports of the rule missing; the failure's message names the file and the message of each, and its cause
 * is the diagnostics themselves.
 */
export const readHits = Effect.fn('readHits')(function* (name: string, output: string, code: string) {
  const report = yield* Effect.mapError(decodeReport(output), (cause) => {
    return LintRunFailed.make({
      cause,
      message: `The lint run of ${name} failed: its report did not decode; standard output:\n${output}`,
    });
  });

  const unruled = withoutRule(report.diagnostics);

  if (Array.isReadonlyArrayNonEmpty(unruled)) {
    return yield* LintRunFailed.make({
      cause: unruled,
      message: `The lint run of ${name} failed: Oxlint reported a diagnostic without a rule (usually a parse error), so the reports of the rule are incomplete:\n${Array.join(parseErrorsOf(name, unruled), '\n')}`,
    });
  }

  return hitsOf(name, report.diagnostics, code);
});
