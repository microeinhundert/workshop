import { Schema } from 'effect';

/**
 * A file a pull request or a comparison changes: its path, how it changed (`added`, `modified`, `removed`, `renamed`
 * …), the lines it adds and removes, and the path it had before a rename (`previous_path`, `null` otherwise).
 */
export const ChangedFileSchema = Schema.Struct({
  additions: Schema.Int.annotate({
    description: 'The number of lines the change adds.',
  }),
  deletions: Schema.Int.annotate({
    description: 'The number of lines the change removes.',
  }),
  path: Schema.String.annotate({
    description: 'The path of the file.',
    examples: ['src/cart/total.ts'],
  }),
  previousPath: Schema.OptionFromNullOr(
    Schema.String.annotate({
      examples: ['src/cart/sum.ts'],
    }),
  ).pipe(
    Schema.annotateEncoded({
      description: 'The path the file had before a rename; `null` otherwise.',
    }),
  ),
  status: Schema.String.annotate({
    description: 'How the file changed, such as `added`, `modified`, `removed` or `renamed`.',
    examples: ['modified'],
  }),
}).pipe(
  Schema.encodeKeys({
    previousPath: 'previous_path',
  }),
  Schema.annotate({
    description: 'A file a pull request or a comparison changes.',
    identifier: 'ChangedFile',
  }),
);

/**
 * A file a pull request or a comparison changes.
 */
export type ChangedFile = typeof ChangedFileSchema.Type;

/**
 * A commit: its hash, its message, its author's name and when it was made (`committed_at`).
 */
export const ForgeCommitSchema = Schema.Struct({
  author: Schema.String.annotate({
    description: "The name of the commit's author.",
    examples: ['Ada Lovelace'],
  }),
  committedAt: Schema.String.annotate({
    description: 'When the commit was made, as an ISO 8601 time.',
    examples: ['2026-11-30T14:05:00Z'],
  }),
  message: Schema.String.annotate({
    description: 'The commit message.',
    examples: ['Fix the checkout total'],
  }),
  sha: Schema.String.annotate({
    description: 'The hash of the commit.',
    examples: ['3f2c1a9e5b7d4c6a8e0f1b2c3d4e5f6a7b8c9d0e'],
  }),
}).pipe(
  Schema.encodeKeys({
    committedAt: 'committed_at',
  }),
  Schema.annotate({
    description: 'A commit.',
    identifier: 'ForgeCommit',
  }),
);

/**
 * A commit.
 */
export type ForgeCommit = typeof ForgeCommitSchema.Type;

/**
 * How a head compares with a base: `ahead`, `behind`, `diverged` or `identical`, by how many commits each way, with the
 * commits the head adds and the files it changes.
 */
export const ComparisonSchema = Schema.Struct({
  aheadBy: Schema.Int.annotate({
    description: 'The number of commits the head is ahead of the base.',
  }),
  behindBy: Schema.Int.annotate({
    description: 'The number of commits the head is behind the base.',
  }),
  commits: Schema.Array(ForgeCommitSchema).annotate({
    description: 'The commits the head adds to the base.',
  }),
  files: Schema.Array(ChangedFileSchema).annotate({
    description: 'The files the head changes against the base.',
  }),
  status: Schema.String.annotate({
    description: 'How the head compares with the base: `ahead`, `behind`, `diverged` or `identical`.',
    examples: ['ahead'],
  }),
}).pipe(
  Schema.encodeKeys({
    aheadBy: 'ahead_by',
    behindBy: 'behind_by',
  }),
  Schema.annotate({
    description: 'How a head compares with a base, by how many commits each way.',
  }),
);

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
