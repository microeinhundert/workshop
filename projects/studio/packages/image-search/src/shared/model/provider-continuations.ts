import { Function, Option, Schema } from 'effect';

import type { ProviderContinuation } from '#src/shared/model/snapshot-provider.ts';

/**
 * The longest parameter of a Commons continuation accepted, so that a cursor's positions stay a small part of it: a
 * JSON character takes at most 6 bytes (`\u00XX`), so two parameters of 200 characters take at most 2 400 bytes, which
 * base64url makes 3 200 characters of the 12 288 a cursor may have; the keys of a resumed round take the rest.
 */
const MAX_PARAMETER_LENGTH = 200;

/**
 * The page a search asks for when it has no continuation.
 */
const FIRST_PAGE = '1';

/**
 * Where a Commons search continues: the only two parameters Commons continues a `generator=search` with, which the
 * next request passes back as they were given.
 */
export const CommonsContinuationSchema = Schema.Struct({
  continue: Schema.String.check(Schema.isMaxLength(MAX_PARAMETER_LENGTH)),
  gsroffset: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(MAX_PARAMETER_LENGTH))),
});

/**
 * Where a search by page number continues (Flickr, Openverse): the number of the next page of its results, which the
 * next request asks for.
 */
export const PageNumberContinuationSchema = Schema.Struct({
  page: Schema.String.check(Schema.isPattern(/^[1-9][0-9]{0,3}$/u)),
});

/**
 * The page a search by page number asks for: the one its continuation names, or the first.
 */
export const pageOf = (continuation: Option.Option<ProviderContinuation>) => {
  return Option.match(continuation, {
    onNone: Function.constant(FIRST_PAGE),
    onSome: (held) => {
      return held.page ?? FIRST_PAGE;
    },
  });
};

/**
 * A continuation by page number, when it is one a cursor can hold.
 */
const heldPageNumber = Schema.decodeOption(PageNumberContinuationSchema);

/**
 * Where a search by page number continues after a page: at the next page number, until the last page of the search or
 * the last page number a cursor can hold, where the search ends.
 */
export const nextPageOf = (page: number, pages: number): Option.Option<ProviderContinuation> => {
  if (page >= pages) {
    return Option.none();
  }

  return heldPageNumber({
    page: `${page + 1}`,
  });
};
