// @public-surface: part of workspace-checks's public surface, so a change here updates its docs in the same change.

import { Effect } from 'effect';

import { checkConstructor } from '#src/features/config/model/check-constructor.ts';
import { NoOptionsSchema } from '#src/features/config/model/no-options.ts';
import { mentionViolations } from '#src/features/structure/lib/project-mentions.ts';
import { repositoryNameViolations } from '#src/features/structure/lib/repository-name.ts';
import { retiredNameViolations } from '#src/features/structure/lib/retired-names.ts';
import { configReference } from '#src/features/structure/model/config-reference.ts';

/**
 * `mention`: every project's name outside its folder, as a word of its own in any case, except in the consumption
 * points the configuration lists for it and in the names of the configuration files and the baseline the run reads.
 */
export const MENTION_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.succeed(
          mentionViolations({
            configFile: configReference(context),
            consumptionPoints: context.description.names.consumptionPoints,
            files: context.files,
            layout: context.description.layout,
            ownFiles: [...context.configFiles, context.baselineFile],
            projects: context.projects,
          }),
        );
      },
    };
  },
  name: 'mention',
  options: NoOptionsSchema,
});

/**
 * `retired-name`: every retired name the configuration lists, outside the folders listed with it.
 */
export const RETIRED_NAME_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.succeed(retiredNameViolations(context.files, context.description.names.retired));
      },
    };
  },
  name: 'retired-name',
  options: NoOptionsSchema,
});

/**
 * `repository-name`: the repository's name outside the places the configuration lists for it.
 */
export const REPOSITORY_NAME_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.succeed(repositoryNameViolations(context.files, context.description.names.repository, configReference(context)));
      },
    };
  },
  name: 'repository-name',
  options: NoOptionsSchema,
});
