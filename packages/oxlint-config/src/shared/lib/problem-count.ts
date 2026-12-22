import { stripVTControlCharacters } from 'node:util';

import { Array, Number, Option, pipe, Schema, SchemaTransformation, String } from 'effect';

/**
 * A diagnostic of the format Oxlint prints when it detects a coding agent, one a line: `<place>: <severity> <message>`.
 */
const AGENT_DIAGNOSTIC = /^.+:\d+:\d+: (?:advice|error|warning) /u;

/**
 * The last two lines of the report Oxlint draws for a person: `Found 2 warnings and 1 error.`, then how long it took.
 */
const DRAWN_TOTALS = /(?:^|\n)Found (?<warnings>\d+) warnings? and (?<errors>\d+) errors?\.\nFinished in [^\n]+\s*$/u;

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
 * The number of problems in a report of Oxlint, warnings included, coloured or not: the total of the format drawn for a
 * person, or else the lines of the one for a coding agent. The total comes first, since a drawn code frame may show a
 * line of the other format. None for text in neither, such as the message of an Oxlint that could not run, or an empty
 * report, which says nothing without the exit code.
 */
export const problemCount = (report: string): Option.Option<number> => {
  const plain = stripVTControlCharacters(report);

  return Option.orElse(drawnCount(plain), () => {
    const listed = Array.filter(String.split(plain, '\n'), (line) => {
      return AGENT_DIAGNOSTIC.test(line);
    });

    return Option.liftPredicate(listed.length, Number.isGreaterThan(0));
  });
};
