import { Array, Schema } from 'effect';

/**
 * How much a diagnostic weighs: an error makes the plugin invalid, a warning names something the host ignores or
 * adjusts.
 */
export const SeveritySchema = Schema.Literals(['error', 'warning']);

/**
 * How much a diagnostic weighs.
 */
export type Severity = typeof SeveritySchema.Type;

/**
 * One problem found in a plugin: a stable code (the host's own code where it has one), the plugin-relative file it is
 * in and a sentence a person can act on.
 */
export const DiagnosticSchema = Schema.Struct({
  code: Schema.String,
  file: Schema.String,
  message: Schema.String,
  severity: SeveritySchema,
});

/**
 * One problem found in a plugin.
 */
export type Diagnostic = typeof DiagnosticSchema.Type;

/**
 * A problem that makes the plugin invalid.
 */
export const failure = (code: string, file: string, message: string): Diagnostic => {
  return {
    code,
    file,
    message,
    severity: 'error',
  };
};

/**
 * A problem the host works around, by ignoring or adjusting what it names.
 */
export const warning = (code: string, file: string, message: string): Diagnostic => {
  return {
    code,
    file,
    message,
    severity: 'warning',
  };
};

/**
 * Whether a diagnostic makes the plugin invalid.
 */
export const isFailure = (diagnostic: Diagnostic) => {
  return diagnostic.severity === 'error';
};

/**
 * The diagnostics of a severity.
 */
export const diagnosticsOf = (diagnostics: readonly Diagnostic[], severity: Severity) => {
  return Array.filter(diagnostics, (diagnostic) => {
    return diagnostic.severity === severity;
  });
};
