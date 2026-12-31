import { checkConstructor, type CheckContext, type Finding, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, Record, Result } from 'effect';

import { BUILD_SCRIPT, type MissingStep, missingSteps } from '#src/features/workspace/lib/stale-builds.ts';

/**
 * The names of the kits: the workspaces that hold a script to build themselves where they are stale.
 */
const kitNames = ({ workspaces }: CheckContext): readonly string[] => {
  return Array.filterMap(workspaces, ({ manifest, name }) => {
    if (!Record.has(manifest.scripts ?? {}, BUILD_SCRIPT)) {
      return Result.failVoid;
    }

    return Result.succeed(name);
  });
};

/**
 * The finding of a script of the workspace in `folder` that may read a stale build.
 */
const missingStepFinding = (folder: string, { kit, script, step }: MissingStep): Finding => {
  return {
    fix: `Give ${folder}/package.json a \`pre${script}\` script that runs \`${step}\`, joined with \` && \` to any other step.`,
    message: `\`${script}\` in ${folder} reads the build of ${kit}, but nothing rebuilds a stale one before it, so it reads the package as it was last built.`,
    subject: `${folder} ${script} ${kit}`,
  };
};

/**
 * Builds the `stale-builds` Check: where a workspace is a kit that can rebuild itself (one
 * with a {@link BUILD_SCRIPT}), or depends on one, the `pre` script of each script that reads
 * the kit's build runs the kit's step. `vp run` and `npm run lint` in the folder both run it;
 * without it they would report valid code as an error for the types of the old build. A step
 * before any other script, such as a `build` that reads a kit, is the workspace's own to add.
 */
export const STALE_BUILDS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        const kits = kitNames(context);

        const findings = Array.flatMap(context.workspaces, (workspace) => {
          return Array.map(missingSteps(workspace, kits), (missing) => {
            return missingStepFinding(workspace.folder, missing);
          });
        });

        return Effect.succeed(findings);
      },
    };
  },
  name: 'stale-builds',
  options: NoOptionsSchema,
});
