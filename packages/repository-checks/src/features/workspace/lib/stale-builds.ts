import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Function, Option, pipe, Record, String } from 'effect';

import { dependencyNames } from '#src/features/workspace/lib/workspace-boundaries.ts';

/**
 * The script of a kit that builds it where its build is missing or older than its sources.
 */
export const BUILD_SCRIPT = 'build-if-stale';

/**
 * The scripts that read the build of each kit a workspace depends on: the types its declarations hold, and its modules.
 */
const READING_SCRIPTS = ['lint', 'typecheck', 'test', 'test:coverage'];

/**
 * A script that reads the build of a kit, with the step that rebuilds a stale one and that its `pre` script lacks.
 */
export interface MissingStep {
  readonly kit: string;
  readonly script: string;
  readonly step: string;
}

/**
 * The command that brings the build of a kit up to date from the folder of a workspace,
 * the kit's own included. It is never cached, since a kit decides itself whether its
 * build is stale, and a cached step would write over a build that another task reads.
 */
const buildStep = (workspace: Workspace, kit: string): string => {
  if (kit === workspace.name) {
    return `vp run --no-cache ${BUILD_SCRIPT}`;
  }

  return `vp run --no-cache ${kit}#${BUILD_SCRIPT}`;
};

/**
 * The scripts of a workspace that read the build of one of the given kits, itself or one its
 * manifest depends on, and whose `pre` script does not run the step that rebuilds a stale one.
 */
export const missingSteps = (workspace: Workspace, kits: readonly string[]): readonly MissingStep[] => {
  const scripts = workspace.manifest.scripts ?? {};
  const read = Array.intersection(kits, [workspace.name, ...dependencyNames(workspace.manifest)]);

  const readers = Array.filter(READING_SCRIPTS, (script) => {
    return Record.has(scripts, script);
  });

  return Array.flatMap(readers, (script) => {
    const before = pipe(Record.get(scripts, `pre${script}`), Option.getOrElse(Function.constant('')), String.split(' && '));

    const steps = Array.map(read, (kit): MissingStep => {
      return {
        kit,
        script,
        step: buildStep(workspace, kit),
      };
    });

    return Array.filter(steps, ({ step }) => {
      return !Array.contains(before, step);
    });
  });
};
