import { isJsonObject } from '@microeinhundert/effect-kit';
import { Array, Function, Option, Predicate, Record, type Schema, SchemaIssue, String, Tuple } from 'effect';

import { clipOf, filePathOf, pathText } from '#src/shared/model/file-path.ts';
import type { FileRefusal } from '#src/shared/model/reader-failures.ts';
import { type Found, foundBy } from '#src/shared/model/reading-rules.ts';
import { type Telling, toldIssue } from '#src/shared/model/told-issue.ts';

/**
 * The most refusals of a file that are told one by one.
 */
const MOST_TOLD = 100;

/**
 * The refusals of an issue, each with the path of what it is about.
 */
const formatIssues = SchemaIssue.makeFormatterStandardSchemaV1();

/**
 * What a Schema refuses a file for, each at its place in the file.
 */
export const foundIn = (json: Schema.Json, issue: SchemaIssue.Issue, telling: Telling): readonly Found[] => {
  const { issues } = formatIssues(toldIssue(issue, telling));

  return Array.map(issues, ({ message, path = [] }) => {
    return {
      message,
      path: filePathOf(json, Array.filter(path, Predicate.isPropertyKey)),
    };
  });
};

/**
 * Why a file of another version of the format is refused, if it is of one.
 */
export const versionFound = (json: Schema.Json, known: number): Option.Option<Found> => {
  const version = Option.flatMap(Option.liftPredicate(json, isJsonObject), Record.get('Version'));

  const other = Option.filter(Option.filter(version, Predicate.isNumber), (given) => {
    return given !== known;
  });

  return Option.map(other, (given) => {
    return foundBy('version-first', {
      message: `the file is of version ${given} of the format, and the reader knows version ${known}`,
      path: ['Version'],
    });
  });
};

/**
 * One thing a file is refused for, with the ID of its Clip where it is in one.
 */
const refusalOf = (json: Schema.Json, { message, path }: Found): FileRefusal => {
  const refusal = {
    message,
    path: pathText(path),
  };

  return Option.match(clipOf(json, path), {
    onNone: Function.constant(refusal),
    onSome: (clip) => {
      return {
        ...refusal,
        clip,
      };
    },
  });
};

/**
 * A refusal in one line, with its place before it.
 */
const lineOf = ({ clip, message, path }: FileRefusal) => {
  if (String.isEmpty(path)) {
    return message;
  }

  if (Predicate.isUndefined(clip)) {
    return `${path}: ${message}`;
  }

  return `${path} (Clip ${clip}): ${message}`;
};

/**
 * The first refusals of a file, and how many there are.
 */
export interface Refused {
  readonly count: number;
  readonly refusals: readonly FileRefusal[];
}

/**
 * What a file is refused for, each once: the forms that a choice has may refuse the same
 * field in the same words. A long file may be wrong everywhere, so no two are compared.
 */
export const refusedFor = (json: Schema.Json, found: readonly Found[]): Refused => {
  const distinct = Record.fromIterableWith(found, (one) => {
    return Tuple.make(`${pathText(one.path)}\n${one.message}`, one);
  });

  const all = Record.values(distinct);

  return {
    count: all.length,
    refusals: Array.map(Array.take(all, MOST_TOLD), (one) => {
      return refusalOf(json, one);
    }),
  };
};

/**
 * What a failure says of the refusals of a file: a line for each it tells, and how many more there are.
 */
export const refusedText = ({ count, refusals }: Refused) => {
  const lines = Array.join(Array.map(refusals, lineOf), '\n');

  if (count === refusals.length) {
    return lines;
  }

  return `${lines}\nand ${count - refusals.length} more`;
};
