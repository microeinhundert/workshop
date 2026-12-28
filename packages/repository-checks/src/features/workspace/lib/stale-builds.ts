import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Function, Option, pipe, Record, Result, Schema, String } from 'effect';

/**
 * The step of a kit that builds it where its build is missing or older than its sources, from the kit's folder.
 */
export const BUILD_STEP = 'tooling/pack/build-if-stale.ts';

/**
 * The scripts that report on the code a package reads: run on a stale build of a kit, each would report on the kit as
 * it was.
 */
const REPORTING_SCRIPTS: readonly string[] = ['lint', 'test', 'test:coverage', 'typecheck'];

/**
 * The part of a workspace's `turbo.json` that says which tasks run before which.
 */
const TurboSchema = Schema.fromJsonString(
  Schema.Struct({
    tasks: Schema.Record(
      Schema.String,
      Schema.Struct({
        dependsOn: Schema.String.pipe(Schema.Array, Schema.optionalKey),
      }),
    ).pipe(Schema.optionalKey),
  }),
);

/**
 * Decodes the text of a `turbo.json`, none where it is no plain JSON that lists what its tasks wait for.
 */
export const decodeTurbo = Schema.decodeOption(TurboSchema);

/**
 * A package that builds itself where it is stale, with the command that does so from the folder of the workspace that
 * reads its build.
 */
export interface SteppedKit {
  readonly name: string;
  readonly step: string;
}

/**
 * A script whose `pre` script and whose task in the `turbo.json` disagree on whether it reads the build of a kit.
 */
export interface StepDeparture {
  /**
   * The name the workspace's `turbo.json` gives the kit's build.
   */
  readonly buildTask: string;
  /**
   * Whether the `pre` script runs the kit's step, which the `turbo.json` gives no reason for; otherwise the `turbo.json`
   * says that the script reads the build, and no step rebuilds a stale one.
   */
  readonly isRebuilt: boolean;
  readonly kit: SteppedKit;
  readonly script: string;
}

/**
 * The tasks a task of a `turbo.json` waits for.
 */
const awaitedTasks = ({ tasks }: typeof TurboSchema.Type, task: string): readonly string[] => {
  return pipe(
    Option.fromUndefinedOr(tasks),
    Option.flatMap(Record.get(task)),
    Option.flatMapNullishOr(({ dependsOn }) => {
      return dependsOn;
    }),
    Option.getOrElse(Array.empty<string>),
  );
};

/**
 * The given tasks and every task they wait for, through the tasks of the same `turbo.json`: a docs app's `test` waits
 * for its `build`, which waits for the kit's.
 */
const withAwaited = (turbo: typeof TurboSchema.Type, tasks: readonly string[]): readonly string[] => {
  const awaited = Array.flatMap(tasks, (task) => {
    return awaitedTasks(turbo, task);
  });

  const further = pipe(awaited, Array.difference(tasks), Array.dedupe);

  if (Array.isReadonlyArrayEmpty(further)) {
    return tasks;
  }

  return withAwaited(turbo, Array.appendAll(tasks, further));
};

/**
 * The names a workspace's `turbo.json` may give the build of a kit, the usual one first: `<package>#build`, and `build`
 * for its own.
 */
const buildTasks = (workspace: Workspace, kit: SteppedKit): Array.NonEmptyReadonlyArray<string> => {
  const named = `${kit.name}#build`;

  if (kit.name === workspace.name) {
    return ['build', named];
  }

  return [named];
};

/**
 * The scripts of a workspace that report on its code, with each kit whose build the workspace's `turbo.json` says they
 * read and whose step their `pre` script does not run, or the other way round.
 */
export const stepDepartures = (workspace: Workspace, turbo: typeof TurboSchema.Type, kits: readonly SteppedKit[]): readonly StepDeparture[] => {
  const scripts = workspace.manifest.scripts ?? {};

  const written = Array.filter(REPORTING_SCRIPTS, (script) => {
    return Record.has(scripts, script);
  });

  return Array.flatMap(written, (script) => {
    const awaited = withAwaited(turbo, [script]);
    const before = pipe(Record.get(scripts, `pre${script}`), Option.getOrElse(Function.constant('')), String.split(' && '));

    return Array.filterMap(kits, (kit) => {
      const tasks = buildTasks(workspace, kit);
      const isRebuilt = Array.contains(before, kit.step);

      const isRead = Array.some(tasks, (task) => {
        return Array.contains(awaited, task);
      });

      if (isRead === isRebuilt) {
        return Result.failVoid;
      }

      return Result.succeed({
        buildTask: Array.headNonEmpty(tasks),
        isRebuilt,
        kit,
        script,
      });
    });
  });
};
