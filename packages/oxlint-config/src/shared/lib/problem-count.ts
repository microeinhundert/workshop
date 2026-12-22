import { stripVTControlCharacters } from 'node:util';

import { Array, Option, pipe, Schema, SchemaTransformation, String } from 'effect';

/**
 * A diagnostic of the format Oxlint prints when it detects a coding agent, one a line: `<place>: <severity> <message>`.
 */
const AGENT_DIAGNOSTIC = /^.+:\d+:\d+: (?:advice|error|warning) /u;

/**
 * The last but one line of the report Oxlint draws for a person: `Found 2 warnings and 1 error.`
 */
const DRAWN_TOTALS = /^Found (?<warnings>\d+) warnings? and (?<errors>\d+) errors?\.$/mu;

/**
 * Reads a number of problems: decimal digits alone.
 */
const decodeCount = Schema.decodeOption(Schema.String.check(Schema.isPattern(/^\d+$/u)).pipe(Schema.decodeTo(Schema.Int, SchemaTransformation.numberFromString)));

/**
 * The number of problems the last lines of a drawn report give, warnings and errors together.
 */
const drawnCount = (report: string): Option.Option<number> => {
  return pipe(
    String.match(report, DRAWN_TOTALS),
    Option.flatMapNullishOr(({ groups }) => {
      return groups;
    }),
    Option.flatMap(({ errors = '', warnings = '' }) => {
      return Option.zipWith(decodeCount(warnings), decodeCount(errors), (warned, failed) => {
        return warned + failed;
      });
    }),
  );
};

/**
 * The number of problems in a report of Oxlint, warnings included, coloured or not: the lines of the format for a
 * coding agent, or the total of the one drawn for a person. None for text in neither, such as the message of an Oxlint
 * that could not run, or an empty report, which says nothing without the exit code.
 */
export const problemCount = (report: string): Option.Option<number> => {
  const plain = stripVTControlCharacters(report);

  const listed = Array.filter(String.split(plain, '\n'), (line) => {
    return AGENT_DIAGNOSTIC.test(line);
  });

  if (Array.isReadonlyArrayNonEmpty(listed)) {
    return Option.some(listed.length);
  }

  return drawnCount(plain);
};
