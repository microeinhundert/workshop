import { Schema } from 'effect';

/**
 * Where a diagnostic points, and how much text it spans.
 */
const SpanSchema = Schema.Struct({
  column: Schema.Finite,
  length: Schema.optionalKey(Schema.Finite),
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
export const DiagnosticSchema = Schema.Struct({
  code: Schema.optionalKey(Schema.String),
  filename: Schema.String,
  labels: Schema.Array(LabelSchema),
  message: Schema.String,
});

/**
 * A diagnostic of Oxlint's JSON report.
 */
export type Diagnostic = typeof DiagnosticSchema.Type;
