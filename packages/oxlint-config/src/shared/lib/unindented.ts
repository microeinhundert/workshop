import { pipe, String } from 'effect';

/**
 * A source text written in a template literal indented by six spaces, without that indentation and the blank lines
 * around it, ending in one line break. The form `house/require-unindent` names for this package, which cannot import
 * `unindent` (`@microeinhundert/effect-kit` lints with it), where the indentation of the lines is part of the output.
 */
export const unindented = (text: string): string => {
  return pipe(text, String.replaceAll(/^ {6}/gmu, ''), String.trim, String.concat('\n'));
};
