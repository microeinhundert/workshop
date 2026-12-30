import { Array, Number, Option, pipe, Result, String } from 'effect';

import { saidText } from '#src/shared/model/said-text.ts';

/**
 * A box of a task list, ticked or not.
 */
const BOX = /^[\t ]*(?:[*+-]|\d+[.)])[\t ]+\[(?<mark>[ Xx])\][\t ]/gmu;

/**
 * A word that says what a pull request does to the issues after it, one or several (`Closes #1, #2 and #3`), of which
 * GitHub reads the first alone. An issue of another repository (`owner/name#1`) has no `#` right after the word.
 */
const NAMED = /(?<![\w-])(?<word>close[ds]?|fix(?:e[ds])?|resolve[ds]?|part of):?\s+(?<issues>#\d+\b(?:(?:\s*,\s*(?:and\s+)?|\s+and\s+)#\d+\b)*)/giu;

/**
 * An issue's or a pull request's number as a text writes it: no colour (`#7f7f7f`),
 * no character reference (`&#39;`) and no issue of another repository.
 */
const REFERENCE = /(?<![\w&/-])#(?<number>\d+)\b/gu;

/**
 * Every match of a pattern in a text.
 */
const matchesOf = (text: string, pattern: RegExp) => {
  return pipe(text, String.matchAll(pattern), Array.fromIterable);
};

/**
 * How many boxes a text has, and how many of them are not ticked.
 */
export const boxesIn = (text: string) => {
  const boxes = matchesOf(saidText(text), BOX);

  const unticked = Array.filter(boxes, ({ groups }) => {
    return groups?.mark === ' ';
  });

  return {
    all: boxes.length,
    unticked: unticked.length,
  };
};

/**
 * The numbers of the issues and pull requests a text names, each once.
 */
export const namedIn = (text: string): readonly number[] => {
  const numbers = Array.map(matchesOf(text, REFERENCE), ({ groups }) => {
    return Option.flatMap(Option.fromUndefinedOr(groups?.number), Number.parse);
  });

  return Array.dedupe(Array.getSomes(numbers));
};

/**
 * What a pull request says it does to issues: those it finishes
 * (`Closes`, `Fixes`, `Resolves`) and those it is a part of.
 */
export const intentionsIn = (text: string) => {
  const [closes, partOf] = Array.partition(matchesOf(saidText(text), NAMED), ({ groups }) => {
    const { issues = '', word = '' } = groups ?? {};

    if (String.toLowerCase(word) !== 'part of') {
      return Result.succeed(namedIn(issues));
    }

    return Result.fail(namedIn(issues));
  });

  return {
    closes: Array.dedupe(Array.flatten(closes)),
    partOf: Array.dedupe(Array.flatten(partOf)),
  };
};
