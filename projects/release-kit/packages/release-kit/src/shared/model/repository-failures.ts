import { Schema } from 'effect';

/**
 * release-kit cannot tell which GitHub repository it releases from: `GITHUB_REPOSITORY` is not set or names no
 * `owner/name`.
 */
export class RepositoryUnknown extends Schema.TaggedError<
  RepositoryUnknown,
  {
    readonly brand: unique symbol;
  }
>()('RepositoryUnknown', {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {}
