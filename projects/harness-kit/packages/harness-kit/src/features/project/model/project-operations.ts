// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Schema } from 'effect';

import { ProjectSchema } from '#src/features/project/model/project-catalog.ts';
import { defineOperation } from '#src/shared/model/protocol-message.ts';

/**
 * `resolve_project`: the project a repository name stands for, `{name}` → the resolved project (`spec.md` §2.4, the
 * fields `ProjectResolver.resolve` returns, snake_case); an unlisted name is refused with `not_found`, which the kit
 * reads as `NotListed`.
 */
export const RESOLVE_PROJECT_OPERATION = defineOperation(
  'resolve_project',
  Schema.Struct({
    name: Schema.String.annotate({
      description: 'The name of the repository to resolve the project of.',
      examples: ['acme/shop'],
    }),
  }),
  ProjectSchema,
);
