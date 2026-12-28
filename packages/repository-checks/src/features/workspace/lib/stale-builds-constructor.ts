import { checkConstructor, type CheckContext, type Finding, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Effect, Option, Path } from 'effect';

import { BUILD_STEP, decodeTurbo, type StepDeparture, stepDepartures, type SteppedKit } from '#src/features/workspace/lib/stale-builds.ts';

/**
 * The workspaces that hold a step to build themselves where they are stale.
 */
const kitsOf = ({ trackedPaths, untrackedPaths, workspaces }: CheckContext) => {
  const paths = Array.appendAll(trackedPaths, untrackedPaths);

  return Array.filter(workspaces, ({ folder }) => {
    return Array.contains(paths, `${folder}/${BUILD_STEP}`);
  });
};

/**
 * The finding of a script of the workspace in `folder` whose `pre` script and `turbo.json` disagree on a kit.
 */
const departureFinding = (folder: string, { buildTask, isRebuilt, kit, script }: StepDeparture): Finding => {
  const subject = `${folder} ${script} ${kit.name}`;

  if (isRebuilt) {
    return {
      fix: `Name \`${buildTask}\` in the \`dependsOn\` of \`${script}\` in ${folder}/turbo.json, or drop the step from \`pre${script}\` in ${folder}/package.json where \`npm run ${script}\` does not read that build.`,
      message: `\`npm run ${script}\` in ${folder} rebuilds a stale ${kit.name} first, but its turbo.json does not say that \`${script}\` reads that build, so turbo neither builds it first nor runs the task again after it changed.`,
      subject,
    };
  }

  return {
    fix: `Give ${folder}/package.json a \`pre${script}\` script that runs \`${kit.step}\`, joined with \` && \` to any other step.`,
    message: `\`npm run ${script}\` in ${folder} reads the build of ${kit.name}, as its turbo.json says, but nothing rebuilds a stale one before it, so it reports on the package as it was last built.`,
    subject,
  };
};

/**
 * The findings of a workspace's `turbo.json`: the file itself where it cannot be read, else the scripts whose `pre`
 * script does not agree with it on the kits they read.
 */
const turboFindings = (workspace: Workspace, text: string, kits: readonly SteppedKit[]): readonly Finding[] => {
  const { folder } = workspace;
  const file = `${folder}/turbo.json`;

  return Option.match(decodeTurbo(text), {
    onNone: () => {
      return [
        {
          fix: `Write ${file} as plain JSON, with the tasks each task waits for as the list \`dependsOn\`, and what a comment would say in the \`description\` of its task.`,
          message: `${file} is not plain JSON that lists what its tasks wait for, so the builds they read are not known.`,
          subject: file,
        },
      ];
    },
    onSome: (turbo) => {
      return Array.map(stepDepartures(workspace, turbo, kits), (departure) => {
        return departureFinding(folder, departure);
      });
    },
  });
};

/**
 * Builds the `stale-builds` Check: where a workspace's `turbo.json` says that its lint, its type check or its tests
 * read the build of a kit that can rebuild itself (one with a {@link BUILD_STEP}), its own build included, the `pre`
 * script of that task runs the kit's step. turbo builds the kit first; `npm run lint` in the folder knows nothing of
 * it, and would report valid code as an error for the types of the old build. It reports each script without the step,
 * and each with a step for a build its `turbo.json` does not say it reads, since turbo then neither builds the kit
 * first nor knows the result as one of its build.
 */
export const STALE_BUILDS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: Effect.fnUntraced(function* (context) {
        const path = yield* Path.Path;
        const kits = kitsOf(context);

        return Array.flatMap(context.workspaces, (workspace) => {
          const turbo = Array.findFirst(context.files, (file) => {
            return file.path === `${workspace.folder}/turbo.json`;
          });

          const steppedKits = Array.map(kits, ({ folder, name }): SteppedKit => {
            return {
              name,
              step: `node ${path.join(path.relative(workspace.folder, folder), BUILD_STEP)}`,
            };
          });

          return Option.match(turbo, {
            onNone: Array.empty,
            onSome: ({ text }) => {
              return turboFindings(workspace, text, steppedKits);
            },
          });
        });
      }),
    };
  },
  name: 'stale-builds',
  options: NoOptionsSchema,
});
