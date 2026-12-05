import type { Location } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Option, pipe, Record, RegExp, String } from 'effect';

/**
 * An argument with a leading `~` and the variables of the line's environment (`$NAME`, `${NAME}`) expanded; a variable
 * it does not know stays.
 */
export const expanded = (location: Location, text: string) => {
  const home = Record.get(location.environment, 'HOME');

  const withHome = Option.match(home, {
    onNone: Function.constant(text),
    onSome: (folder) => {
      return pipe(text, String.replace(/^~(?=\/|$)/u, folder));
    },
  });

  return Array.reduce(Record.toEntries(location.environment), withHome, (current, [name, value]) => {
    const escaped = RegExp.escape(name);

    return pipe(current, String.replaceAll(new RegExp.RegExp(`\\$(?:\\{${escaped}\\}|${escaped}(?![A-Za-z0-9_]))`, 'gu'), value));
  });
};
