import { pipe, String } from 'effect';

/**
 * A note on the workflow run's page: an error for a failure that needs a person, a warning or a notice otherwise.
 */
export interface Annotation {
  readonly level: 'error' | 'notice' | 'warning';
  readonly message: string;
  readonly title: string;
}

/**
 * Escapes the text of a workflow command's message: `%`, then line breaks.
 */
const escapeData = (text: string) => {
  return pipe(text, String.replaceAll('%', '%25'), String.replaceAll('\r', '%0D'), String.replaceAll('\n', '%0A'));
};

/**
 * Escapes a workflow command's property value: as a message, then `:` and `,`.
 */
const escapeProperty = (text: string) => {
  return pipe(text, escapeData, String.replaceAll(':', '%3A'), String.replaceAll(',', '%2C'));
};

/**
 * The workflow command GitHub Actions turns into an annotation (`::error title=…::message`).
 */
export const workflowCommand = (annotation: Annotation) => {
  return `::${annotation.level} title=${escapeProperty(annotation.title)}::${escapeData(annotation.message)}`;
};
