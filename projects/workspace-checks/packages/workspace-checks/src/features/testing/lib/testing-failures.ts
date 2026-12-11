import { Schema } from 'effect';

/**
 * git refused to make a temporary repository, or to stage its files: what it wrote to its standard error says why.
 */
export class RepositoryUnprepared extends Schema.TaggedError<
  RepositoryUnprepared,
  {
    readonly brand: unique symbol;
  }
>()('RepositoryUnprepared', {
  message: Schema.String,
  stderr: Schema.String,
}) {}
