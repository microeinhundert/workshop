import { Schema } from 'effect';

/**
 * A repository of the forge: its `owner/name`, default branch and URL, and whether it is private or archived.
 */
export const ForgeRepositorySchema = Schema.Struct({
  archived: Schema.Boolean.annotate({
    description: 'Whether the repository is archived.',
  }),
  defaultBranch: Schema.String.annotate({
    description: 'The branch pull requests merge into by default.',
    examples: ['main'],
  }),
  nameWithOwner: Schema.String.annotate({
    description: 'The name of the repository with its owner, as `owner/name`.',
    examples: ['acme/shop'],
  }),
  private: Schema.Boolean.annotate({
    description: 'Whether the repository is private.',
  }),
  url: Schema.String.annotate({
    description: 'The URL of the repository on the forge.',
    examples: ['https://github.com/acme/shop'],
  }),
}).pipe(
  Schema.encodeKeys({
    defaultBranch: 'default_branch',
    nameWithOwner: 'name_with_owner',
  }),
  Schema.annotate({
    description: 'A repository of the forge.',
  }),
);
