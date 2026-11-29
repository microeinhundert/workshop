import { Array, Option, pipe, Predicate, Record, String } from 'effect';

import type { CommonsImageInfo } from '#src/features/commons/model/commons-responses.ts';

/**
 * Markup a metadata value may hold.
 */
const MARKUP = /<[^>]*>/gu;

/**
 * Runs of whitespace, which plain text writes as one space.
 */
const WHITESPACE = /\s+/gu;

/**
 * The character references Commons writes in its metadata text, and the characters they stand for.
 */
const CHARACTER_REFERENCES: readonly (readonly [RegExp, string])[] = [
  [/&quot;/gu, '"'],
  [/&#0?39;/gu, "'"],
  [/&lt;/gu, '<'],
  [/&gt;/gu, '>'],
  [/&nbsp;/gu, ' '],
  [/&amp;/gu, '&'],
];

/**
 * A metadata value as plain text: its markup removed, its character references resolved and its whitespace
 * collapsed.
 */
const plainText = (markup: string) => {
  const text = Array.reduce(CHARACTER_REFERENCES, pipe(markup, String.replaceAll(MARKUP, '')), (resolved, [reference, character]) => {
    return pipe(resolved, String.replaceAll(reference, character));
  });

  return pipe(text, String.replaceAll(WHITESPACE, ' '), String.trim);
};

/**
 * The text of a field of a file's extended metadata, when it holds any.
 */
export const metadataText = (info: CommonsImageInfo, name: string) => {
  return pipe(
    Option.fromUndefinedOr(info.extmetadata),
    Option.flatMap(Record.get(name)),
    Option.map((field) => {
      return field.value;
    }),
    Option.filter(Predicate.isString),
    Option.map(plainText),
    Option.filter(String.isNonEmpty),
  );
};

/**
 * The raw text of a field of a file's extended metadata, markup included.
 */
export const metadataMarkup = (info: CommonsImageInfo, name: string) => {
  return pipe(
    Option.fromUndefinedOr(info.extmetadata),
    Option.flatMap(Record.get(name)),
    Option.map((field) => {
      return field.value;
    }),
    Option.filter(Predicate.isString),
  );
};

/**
 * The text of a field of a file's common metadata, its own EXIF, IPTC and XMP.
 */
export const fileMetadataText = (info: CommonsImageInfo, name: string) => {
  return pipe(
    Array.findFirst(info.commonmetadata ?? [], (field) => {
      return field.name === name;
    }),
    Option.map((field) => {
      return field.value;
    }),
    Option.filter(Predicate.isString),
  );
};
