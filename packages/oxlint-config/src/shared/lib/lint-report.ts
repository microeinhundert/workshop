import { Array, Function, Option, pipe, Predicate, Result, Schema } from 'effect';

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
 * One diagnostic of Oxlint's JSON report: its file, message and positions, and the rule that reported it. A parse
 * error has no `code`, since no rule raised it.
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
 * A diagnostic as one line: `<package>/<file>:<line>:<column> <message>`.
 */
const lineOf = (name: string, diagnostic: Diagnostic): string => {
  return `${name}/${diagnostic.filename}:${positionOf(diagnostic.labels)} ${diagnostic.message}`;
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
 * The lines of the parse errors: Oxlint reports a file it cannot parse as a diagnostic with no rule, whatever rule the
 * run asked for, and the file's reports of any rule are missing.
 */
export const parseErrorsOf = (name: string, diagnostics: readonly Diagnostic[]): readonly string[] => {
  return Array.filterMap(diagnostics, (diagnostic) => {
    if (Predicate.isNotUndefined(diagnostic.code)) {
      return Result.failVoid;
    }

    return Result.succeed(lineOf(name, diagnostic));
  });
};
