import { Array, Formatter, pipe, Predicate, SchemaIssue } from 'effect';
import type { StandardSchemaV1 } from 'effect/StandardSchema';

import { NO_SUCH_FIELD } from '#src/shared/model/forbidden-field.ts';

/**
 * The refusals of an issue, each with the path of what it is about.
 */
const formatRefusals = SchemaIssue.makeFormatterStandardSchemaV1();

/**
 * One refusal as Effect writes it in an error's message: with its path beneath it, `at ["uses"][0]`, where it is about
 * a part of the command.
 */
const textOf = ({ message, path = [] }: StandardSchemaV1.Issue) => {
  const keys = Array.filter(path, Predicate.isPropertyKey);

  if (Array.isReadonlyArrayEmpty(keys)) {
    return message;
  }

  const steps = Array.map(keys, (key) => {
    return `[${Formatter.format(key)}]`;
  });

  return `${message}\n  at ${Array.join(steps, '')}`;
};

/**
 * The texts of some refusals, each once, a line or two for each.
 */
const textsOf = (issues: readonly StandardSchemaV1.Issue[]) => {
  return pipe(issues, Array.map(textOf), Array.dedupe, Array.join('\n'));
};

/**
 * Why the client refuses a command. A choice between forms, such as a use's preset or its layers, is refused by each of
 * them: the form that was not meant refuses the other's field, which says nothing while any other refusal does, and
 * what several forms refuse in the same words is said once.
 */
export const refusalText = (issue: SchemaIssue.Issue) => {
  const { issues } = formatRefusals(issue);

  const telling = Array.filter(issues, ({ message }) => {
    return message !== NO_SUCH_FIELD;
  });

  if (Array.isReadonlyArrayEmpty(telling)) {
    return textsOf(issues);
  }

  return textsOf(telling);
};
