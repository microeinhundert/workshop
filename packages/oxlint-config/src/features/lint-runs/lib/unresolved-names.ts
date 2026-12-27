import { stripVTControlCharacters } from 'node:util';

import { Array, Option, Predicate, String } from 'effect';

/**
 * The TypeScript diagnostics of a name or module that does not resolve: a name not found (`TS2304`, `TS2552` with a
 * suggestion), a namespace not found (`TS2503`), a module not found (`TS2307`) and a member a module does not export
 * (`TS2305`, `TS2724` with a suggestion). Every type-aware report at the same place follows from one of them.
 */
const UNRESOLVED_CODES: readonly string[] = ['TS2304', 'TS2305', 'TS2307', 'TS2503', 'TS2552', 'TS2724'];

/**
 * A diagnostic of Oxlint's compact format, the one it prints when it detects a coding agent: `<place>: <severity>
 * typescript(<code>): <message>` on one line.
 */
const COMPACT_DIAGNOSTIC = /^(?<place>\S+:\d+:\d+): \w+ (?<diagnostic>typescript\((?<code>TS\d+)\): .*)$/u;

/**
 * The header of a diagnostic of Oxlint's graphical format: its severity mark, then `typescript(<code>): <message>`.
 */
const GRAPHICAL_DIAGNOSTIC = /^\s*\S\s+(?<diagnostic>typescript\((?<code>TS\d+)\): .*)$/u;

/**
 * The first line of the frame under a graphical diagnostic, which names its place: `,-[<place>]`, or `╭─[<place>]` when
 * Oxlint draws for a terminal.
 */
const GRAPHICAL_FRAME = /^\s*(?:,-|╭─)\[(?<place>.+)\]\s*$/u;

/**
 * The named groups of a match of the given pattern in a line, when it matches.
 */
const groupsOf = (
  line: string,
  pattern: RegExp,
): Option.Option<{
  readonly [name: string]: string;
}> => {
  return Option.flatMapNullishOr(String.match(line, pattern), ({ groups }) => {
    return groups;
  });
};

/**
 * The entry `<place>: typescript(<code>): <message>` of a diagnostic, when its code is one of the
 * {@link UNRESOLVED_CODES}.
 */
const unresolvedEntry = (place: string, diagnostic: string, code: string): Option.Option<string> => {
  return Option.liftPredicate(`${place}: ${diagnostic}`, () => {
    return Array.contains(UNRESOLVED_CODES, code);
  });
};

/**
 * The unresolved name a line of a report names, with its place: read from the line itself in the compact format, and
 * from the frame on the next line in the graphical one.
 */
const unresolvedAt = (line: string, next: Option.Option<string>): Option.Option<string> => {
  return Option.match(groupsOf(line, COMPACT_DIAGNOSTIC), {
    onNone: () => {
      return Option.flatMap(groupsOf(line, GRAPHICAL_DIAGNOSTIC), ({ code = '', diagnostic = '' }) => {
        return Option.flatMap(
          Option.flatMap(next, (frame) => {
            return groupsOf(frame, GRAPHICAL_FRAME);
          }),
          ({ place = '' }) => {
            return unresolvedEntry(place, diagnostic, code);
          },
        );
      });
    },
    onSome: ({ code = '', diagnostic = '', place = '' }) => {
      return unresolvedEntry(place, diagnostic, code);
    },
  });
};

/**
 * The names and modules TypeScript cannot resolve in a report of Oxlint, compact or graphical, coloured or not, each as
 * `<file>:<line>:<column>: typescript(<code>): <message>`, in the order of the report.
 */
export const unresolvedNames = (report: string): readonly string[] => {
  const lines = Array.map(String.split(report, '\n'), (line) => {
    return stripVTControlCharacters(line);
  });

  return Array.getSomes(
    Array.map(lines, (line, index) => {
      return unresolvedAt(line, Array.get(lines, index + 1));
    }),
  );
};

/**
 * The notice a failed lint prints, to standard error, when its report holds names or modules TypeScript cannot
 * resolve: each one makes the type checker read what it names as `error`, so a single missing import also reports
 * every unsafe use of it (`no-unsafe-*`) and every Effect rule that needs its type (`effecttsgo(…)`), and buries the
 * one diagnostic to fix among them.
 */
export const unresolvedNamesNotice = (entries: readonly string[]): string => {
  const several = Predicate.isTupleOfAtLeast(entries, 2);

  return `TypeScript cannot resolve ${entries.length} ${several ? 'names or modules' : 'name or module'} in the report above, and the type-aware reports at the same places (\`no-unsafe-*\`, \`effecttsgo(…)\`) follow from ${several ? 'them' : 'it'}; fix these first:\n${Array.join(
    Array.map(entries, (entry) => {
      return `  ${entry}`;
    }),
    '\n',
  )}`;
};
