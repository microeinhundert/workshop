import { Context, Duration, Effect, Layer, Tuple } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import type { Spawner } from '#src/shared/api/bounded-command.ts';
import { runBuildCommand } from '#src/shared/api/build-command.ts';
import { readRunPlace, rerunWords } from '#src/shared/api/run-place.ts';
import { BuildScriptFailed } from '#src/shared/model/build-script-failures.ts';

/**
 * How long a script may take before it is stopped, outside the workflow's build job, whose own limit says it there
 * (`buildTimeLeft`): a native build takes many minutes, and whoever started it can stop it.
 */
const SCRIPT_TIMEOUT = Duration.hours(6);

/**
 * How release-kit runs the scripts of a workspace's manifest that build its release files.
 */
interface BuildScriptsPort {
  /**
   * Runs a script of the manifest in an absolute folder, there, its output on
   * standard error as it comes. A helper the script leaves running is not waited for.
   */
  readonly run: (folder: string, script: string) => Effect.Effect<void, BuildScriptFailed>;
}

/**
 * The options of a script run in a folder: the job's environment without the workflow's
 * token, since the script runs the target's own code, which has no use for it.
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
 * Runs a script with `npm run`, silenced so that its output is what the script printed, without npm's own lines.
 */
const runScript = (spawner: Spawner) => {
  return Effect.fn('BuildScripts.run')(function* (folder: string, script: string) {
    const line = Tuple.make('npm', 'run', '--silent', '--', script);
    const place = yield* readRunPlace;

    yield* runBuildCommand(spawner, {
      failed: (words) => {
        return BuildScriptFailed.make(words);
      },
      fix: `Run \`npm run ${script}\` in ${folder} and correct what it reports, then ${rerunWords(place)}.`,
      line,
      options: optionsIn(folder),
      place,
      tool: 'npm',
      usual: SCRIPT_TIMEOUT,
    });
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
