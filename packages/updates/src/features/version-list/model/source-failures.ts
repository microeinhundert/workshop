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
 * The Version list is not signed with the key it has to be signed with, or is no list.
 */
export class VersionListUntrusted extends Schema.TaggedError<
  VersionListUntrusted,
  {
    readonly brand: unique symbol;
  }
>()('VersionListUntrusted', {
  cause: ServerOnlyCause,
}) {}
