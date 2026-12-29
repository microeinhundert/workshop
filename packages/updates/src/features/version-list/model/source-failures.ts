import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * What was wrong with something that came from the source of a product's
 * Versions, in words: the cause of a failure where no other error is.
 */
export class SourceFault extends Schema.TaggedError<
  SourceFault,
  {
    readonly brand: unique symbol;
  }
>()('SourceFault', {
  message: Schema.String,
}) {}

/**
 * No trusted key has signed the Version list as it is. It is a failure apart from
 * the other faults of a list, since whoever signs lists can name the key that has.
 */
export class ListUnsigned extends Schema.TaggedError<
  ListUnsigned,
  {
    readonly brand: unique symbol;
  }
>()('ListUnsigned', {
  message: Schema.String,
}) {}

/**
 * Whether this package found a fault itself and said it in words, which name no address and no folder.
 */
export const isWordedFault = Schema.is(Schema.Union([ListUnsigned, SourceFault]));

/**
 * The Version list is not to be trusted: no trusted key has signed it, it is of
 * another product, it is older than one that was accepted before, or it is no list.
 */
export class VersionListUntrusted extends Schema.TaggedError<
  VersionListUntrusted,
  {
    readonly brand: unique symbol;
  }
>()('VersionListUntrusted', {
  cause: ServerOnlyCause,
}) {}
