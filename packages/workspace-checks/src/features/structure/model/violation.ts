import { Schema } from 'effect';

/**
 * The repository checks, each a kind of violation: a workspace outside the allowed folders, a workspace inside another,
 * a workspace whose name does not match its folder, a shared package that depends on a project, a project's name
 * outside its folder, a retired name, the repository's name outside its listed places, a project's missing files, a relative Markdown link to a path that does not exist, and a
 * package's entry module not named after its export.
 */
export const CheckSchema = Schema.Literals(['location', 'nesting', 'name', 'dependency', 'mention', 'retired-name', 'repository-name', 'project-files', 'broken-link', 'entry-module']);

/**
 * One of the repository checks.
 */
export type Check = typeof CheckSchema.Type;

/**
 * What one check found: the check, the subject that identifies the finding across runs (a folder, a file, a file and
 * the name it holds), and the message that says what is wrong, where, and where it belongs instead.
 */
export const ViolationSchema = Schema.Struct({
  check: CheckSchema,
  message: Schema.String,
  subject: Schema.String,
});

/**
 * What one check found.
 */
export type Violation = typeof ViolationSchema.Type;

/**
 * A violation of a check, about a subject, with its message.
 */
export const violation = (check: Check, subject: string, message: string): Violation => {
  return {
    check,
    message,
    subject,
  };
};
