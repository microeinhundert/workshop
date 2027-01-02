import { Array, Duration, Number, Record, Schema } from 'effect';

import { startsWithPrefix, unmatchedPrefixes } from '#src/features/automation-tests/model/test-prefix.ts';

/**
 * How long each Automation test took when it last passed, seconds, by its full name.
 */
export const TestSeconds = Schema.Record(Schema.String, Schema.Finite);

/**
 * The seconds of some tests by their names.
 */
export type TestSeconds = typeof TestSeconds.Type;

/**
 * About how long the tests of one Spec take together: what a name prefix counts for that no time is known of.
 */
const USUAL_SPEC = Duration.seconds(7);

/**
 * The time of tests that makes a further process worth its
 * start: an engine needs about 21 s before its first test.
 */
const WORTH_A_PART = Duration.seconds(30);

/**
 * About how long the tests under some name prefixes take, seconds, each test once though several prefixes name it.
 */
const secondsUnder = (known: TestSeconds, prefixes: readonly string[]) => {
  const named = Record.filter(known, (_seconds, name) => {
    return Array.some(prefixes, (prefix) => {
      return startsWithPrefix(name, prefix);
    });
  });

  const unknown = unmatchedPrefixes(Record.keys(known), prefixes);

  return Number.sumAll(Record.values(named)) + unknown.length * Duration.toSeconds(USUAL_SPEC);
};

/**
 * How many processes of the engine are worth starting for the tests under some name
 * prefixes, by how long they took the last time: one at the least.
 */
export const partsWorth = (known: TestSeconds, prefixes: readonly string[]) => {
  return Number.max(1, Math.floor(secondsUnder(known, prefixes) / Duration.toSeconds(WORTH_A_PART)));
};
