import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * What was wrong with something that came from the source of a product's Versions, in words: the cause of a failure
 * where no other error is.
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
 * The Version list is not to be trusted: no trusted key has signed it, it is of another product, it is older than one
 * that was accepted before, or it is no list.
 */
export class VersionListUntrusted extends Schema.TaggedError<
  VersionListUntrusted,
  {
    readonly brand: unique symbol;
  }
>()('VersionListUntrusted', {
  cause: ServerOnlyCause,
}) {}
