import { Array, Option, pipe, Predicate, Record, String } from 'effect';

import type { CommonsImageInfo } from '#src/features/commons/model/commons-responses.ts';
import { wikitextLinksAsText } from '#src/features/commons/model/commons-wikitext.ts';
import { plainText } from '#src/shared/lib/plain-text.ts';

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
    Option.map((value) => {
      return pipe(plainText(value), wikitextLinksAsText);
    }),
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
