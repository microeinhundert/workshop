import { isJsonArray, isJsonObject } from '@microeinhundert/effect-kit';
import { Array, Number, Predicate, Record, type Schema, String } from 'effect';

import { type DocumentPath, type Refusal, refusedBy } from '#src/shared/model/refusal.ts';

/**
 * The largest number of an entry or a preset: that of a seed, the largest the client has a limit for. An
 * angle has no limit there, and two of 1e308 overflow as the Stage takes one from the other.
 */
const LARGEST_NUMBER = 65_535;

/**
 * What the numbers of an entry or a preset lie within.
 */
const LARGEST_RANGE = {
  maximum: LARGEST_NUMBER,
  minimum: -LARGEST_NUMBER,
};

/**
 * The field whose list counts its places, so an empty object in it is a blade that nothing changes.
 */
const BLADES = 'framing';

/**
 * Whether a value stands in the list of the framing blades. The file writes the field's name with a capital.
 */
const isBlade = (path: DocumentPath) => {
  const list = path.at(-2);

  if (!Predicate.isString(list) || !Predicate.isNumber(path.at(-1))) {
    return false;
  }

  return String.toLowerCase(list) === BLADES;
};

/**
 * Why a single value is refused, if it is.
 */
const valueRefusals = (value: Schema.Json, path: DocumentPath): readonly Refusal[] => {
  if (Predicate.isNumber(value) && Number.clamp(value, LARGEST_RANGE) !== value) {
    return [
      refusedBy('small-numbers', {
        issue: `a number is ${-LARGEST_NUMBER} to ${LARGEST_NUMBER}`,
        path,
      }),
    ];
  }

  if (isJsonObject(value) && Record.isEmptyReadonlyRecord(value) && !isBlade(path)) {
    return [
      refusedBy('no-empty-object', {
        issue: 'an empty object says nothing: leave the field out',
        path,
      }),
    ];
  }

  return [];
};

/**
 * What an entry or a preset holds, however deep, that says nothing or is too large to count with.
 */
export const saidRefusals = (value: Schema.Json, path: DocumentPath = []): readonly Refusal[] => {
  if (isJsonArray(value)) {
    return Array.flatMap(value, (element, index) => {
      return saidRefusals(element, [...path, index]);
    });
  }

  if (!isJsonObject(value) || Record.isEmptyReadonlyRecord(value)) {
    return valueRefusals(value, path);
  }

  return Array.flatMap(Record.toEntries(value), ([key, held]) => {
    return saidRefusals(held, [...path, key]);
  });
};
