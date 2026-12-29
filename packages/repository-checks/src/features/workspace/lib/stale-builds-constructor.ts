import { checkConstructor, type CheckContext, type Finding, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Effect, Function, Option, Path, pipe, Predicate, String } from 'effect';

import { BUILD_SCRIPT, decodeTurbo, type StepDeparture, stepDepartures, type SteppedKit } from '#src/features/workspace/lib/stale-builds.ts';

/**
 * The `turbo.json` a workspace without one stands for: no task of it names a build.
 */
const NO_TASKS = '{}';

/**
 * The workspaces that hold a script to build themselves where they are stale.
 */
const kitsOf = ({ workspaces }: CheckContext) => {
  return Array.filter(workspaces, ({ manifest }) => {
    return Predicate.isNotUndefined(manifest.scripts?.[BUILD_SCRIPT]);
  });
};

/**
 * The command that runs a kit's script from the folder of a workspace, the kit's own included.
 */
const buildStep = (fromWorkspace: string): string => {
  if (String.isEmpty(fromWorkspace)) {
    return `npm run -s ${BUILD_SCRIPT}`;
  }

  return `npm run -s ${BUILD_SCRIPT} --prefix ${fromWorkspace}`;
};

/**
 * What to do about a step the `turbo.json` gives no reason for: name the build, or drop the step. Only the second fits
 * the script that makes the build, since a task does not wait for itself.
 */
const unnamedBuildFix = (folder: string, { buildTask, script }: StepDeparture): string => {
  if (buildTask === script) {
    return `Drop the step from \`pre${script}\` in ${folder}/package.json: \`npm run ${script}\` makes that build itself.`;
  }

  return `Name \`${buildTask}\` in the \`dependsOn\` of \`${script}\` in ${folder}/turbo.json, or drop the step from \`pre${script}\` in ${folder}/package.json where \`npm run ${script}\` does not read that build.`;
};

/**
 * The finding of a script of the workspace in `folder` whose `pre` script and `turbo.json` disagree on a kit.
 */
const departureFinding = (folder: string, departure: StepDeparture): Finding => {
  const { isRebuilt, kit, script } = departure;
  const subject = `${folder} ${script} ${kit.name}`;

  if (isRebuilt) {
    return {
      fix: unnamedBuildFix(folder, departure),
      message: `\`npm run ${script}\` in ${folder} rebuilds a stale ${kit.name} first, but its turbo.json does not say that \`${script}\` reads that build, so turbo does not build it first, and the step builds it inside the task instead.`,
      subject,
    };
  }

  return {
    fix: `Give ${folder}/package.json a \`pre${script}\` script that runs \`${kit.step}\`, joined with \` && \` to any other step.`,
    message: `\`npm run ${script}\` in ${folder} reads the build of ${kit.name}, as its turbo.json says, but nothing rebuilds a stale one before it, so it reads the package as it was last built.`,
    subject,
  };
};

/**
 * The findings of a workspace's `turbo.json`: the file itself where it cannot be read,
 * else the scripts whose `pre` script does not agree with it on the kits they read.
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
 * Builds the `stale-builds` Check: where a workspace's `turbo.json` says that a script reads the build of a kit that
 * can rebuild itself (one with a {@link BUILD_SCRIPT}), its own build included, the `pre` script of that script runs
 * the kit's step. turbo builds the kit first; `npm run lint` in the folder knows nothing of it, and would report valid
 * code as an error for the types of the old build, as `npm run build` would write pages from it. It reports each
 * script without the step, and each with a step for a build its `turbo.json` does not say it reads, a missing file
 * included, since turbo then does not build the kit first and the step builds it inside the task, unseen by turbo.
 */
export const STALE_BUILDS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: Effect.fnUntraced(function* (context) {
        const path = yield* Path.Path;
        const kits = kitsOf(context);

        return Array.flatMap(context.workspaces, (workspace) => {
          const turbo = pipe(
            context.files,
            Array.findFirst((file) => {
              return file.path === `${workspace.folder}/turbo.json`;
            }),
            Option.match({
              onNone: Function.constant(NO_TASKS),
              onSome: ({ text }) => {
                return text;
              },
            }),
          );

          const steppedKits = Array.map(kits, ({ folder, name }): SteppedKit => {
            return {
              name,
              step: buildStep(path.relative(workspace.folder, folder)),
            };
          });

          return turboFindings(workspace, turbo, steppedKits);
        });
      }),
    };
  },
  name: 'stale-builds',
  options: NoOptionsSchema,
});
