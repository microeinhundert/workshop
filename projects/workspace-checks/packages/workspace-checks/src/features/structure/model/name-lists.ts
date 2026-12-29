// @public-surface: part of workspace-checks's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

/**
 * A file allowed to hold a name the checks otherwise refuse there, with the reason it may.
 */
export const ListedPlaceSchema = Schema.Struct({
  file: Schema.String.annotate({
    description: 'The path of one file, relative to the repository root.',
    examples: ['README.md'],
  }),
  reason: Schema.String.annotate({
    description: 'Why the file may hold the name.',
  }),
});

/**
 * A consumption point: a file outside a project's folder that may name the project, because it consumes it (a
 * dependency entry, an import, a command, the project's own workflow, the glossary map), with the reason. A path that
 * ends in a slash names a folder, and covers every file below it (the pending changesets, which come and go).
 */
export const ConsumptionPointSchema = Schema.Struct({
  file: Schema.String.annotate({
    description: 'The path of the file, relative to the repository root; one that ends in `/` covers every file below that folder.',
    examples: ['.github/workflows/billing.yml'],
  }),
  projects: Schema.Array(Schema.String).annotate({
    description: 'The projects it may name, each by the name of its folder.',
    examples: [['billing']],
  }),
  reason: Schema.String.annotate({
    description: 'Why the file names them.',
  }),
});

/**
 * A consumption point.
 */
export type ConsumptionPoint = typeof ConsumptionPointSchema.Type;

/**
 * A retired name and the files and folders, relative to the repository root, where it still names something real.
 */
export const RetiredNameSchema = Schema.Struct({
  allowedIn: Schema.Array(Schema.String).annotate({
    description: 'The files and folders that may still hold the name: every path that starts with one of these texts, so end a folder in `/`.',
    examples: [['CHANGELOG.md', 'docs/history/']],
  }),
  name: Schema.String.annotate({
    description: 'The name that must not come back, found exactly as written, upper and lower case included.',
    examples: ['paygate'],
  }),
});

/**
 * A retired name.
 */
export type RetiredName = typeof RetiredNameSchema.Type;
