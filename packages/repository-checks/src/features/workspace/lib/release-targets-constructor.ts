import { checkConstructor, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, Option } from 'effect';

import { unshippedPackages } from '#src/features/workspace/lib/release-targets.ts';

/**
 * How to fix an unshipped package: keep it private, or ship it.
 */
const FIX = 'Mark the package `"private": true` in its package.json, or ship it: name it as the `workspace` of a target in a release.config.ts of its project.';

/**
 * Builds the `release-targets` Check: every workspace in a project's folder is `private`, or a target of a
 * `release.config.ts` in the same project's folder ships it, since the boundary checks count a package that is not
 * private as published (ADR 0031). It reports each package that is neither, by its folder. A layout without projects
 * has nothing to report.
 */
export const RELEASE_TARGETS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        const unshipped = Option.match(Option.fromUndefinedOr(context.description.layout.projects), {
          onNone: Array.empty,
          onSome: ({ folder }) => {
            return unshippedPackages(folder, context.workspaces, context.files);
          },
        });

        return Effect.succeed(
          Array.map(unshipped, ({ folder, name, project }) => {
            return {
              fix: FIX,
              message: `The package ${name} of ${folder} is not private, so the boundary checks count it as published, but no target of a release.config.ts of the project ${project} ships it.`,
              subject: folder,
            };
          }),
        );
      },
    };
  },
  name: 'release-targets',
  options: NoOptionsSchema,
});
