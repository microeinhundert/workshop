import { Array, Context, Duration, Effect, Layer, Tuple } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { exitedOutputs, runBoundedCommand, type Spawner } from '#src/shared/api/bounded-command.ts';
import { BUILD_TIMED_OUT_FIX, buildTimeLeft } from '#src/shared/api/build-deadline.ts';
import { readRunPlace, rerunWords } from '#src/shared/api/run-place.ts';
import { unfinishedWords } from '#src/shared/api/unfinished-process.ts';
import { BuildScriptFailed } from '#src/shared/model/build-script-failures.ts';

/**
 * How long a script may take before it is stopped, outside the workflow's build job, whose own limit says it there
 * ({@link buildTimeLeft}): a native build takes many minutes, and whoever started it can stop it.
 */
const SCRIPT_TIMEOUT = Duration.hours(6);

/**
 * How release-kit runs the scripts of a workspace's manifest that build its release files.
 */
interface BuildScriptsPort {
  /**
   * Runs a script of the manifest in an absolute folder, there.
   */
  readonly run: (folder: string, script: string) => Effect.Effect<void, BuildScriptFailed>;
}

/**
 * The options of a script run in a folder: the job's environment without the workflow's token, since the script runs
 * the target's own code, which has no use for it.
 */
const optionsIn = (folder: string) => {
  return {
    cwd: folder,
    env: {
      GH_TOKEN: undefined,
      GITHUB_TOKEN: undefined,
    },
    extendEnv: true,
  };
};

/**
 * Runs a script with `npm run`, silenced so that a failure shows what the script printed and not npm's own lines.
 */
const runScript = (spawner: Spawner) => {
  return Effect.fn('BuildScripts.run')(function* (folder: string, script: string) {
    const line = Tuple.make('npm', 'run', '--silent', '--', script);
    const timeout = yield* buildTimeLeft(SCRIPT_TIMEOUT);
    const place = yield* readRunPlace;

    const run = yield* runBoundedCommand(spawner, {
      line,
      options: optionsIn(folder),
      timeout,
    }).pipe(
      Effect.mapError((error) => {
        return BuildScriptFailed.make(
          unfinishedWords({
            line: Array.join(line, ' '),
            place,
            timedOut: BUILD_TIMED_OUT_FIX,
            tool: 'npm',
          })(error),
        );
      }),
    );

    if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
      return yield* BuildScriptFailed.make({
        fix: `Run \`npm run ${script}\` in ${folder} and correct what it reports, then ${rerunWords(place)}.`,
        message: exitedOutputs(line, run),
      });
    }
  });
};

/**
 * The installed npm.
 */
const make = Effect.gen(function* () {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const scripts: BuildScriptsPort = {
    run: runScript(childProcessSpawner),
  };

  return scripts;
});

/**
 * The scripts that build release files. `BuildScripts.layerNoDeps` is the installed npm; tests run against its fake
 * over the in-memory world (`tests/helpers/fake-build-scripts.ts`).
 */
export class BuildScripts extends Context.Service<BuildScripts, BuildScriptsPort>()('@microeinhundert/release-kit/shared/api/build-scripts/BuildScripts', {
  make,
}) {
  /**
   * The installed npm, over the process spawner the layer is given.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
