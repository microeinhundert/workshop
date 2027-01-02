import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The checks of one TLA+ model with `everystate`, for a suite that runs apart (`*.model-checks.test.ts`): given the
 * suite's folder (`import.meta.dirname`) and the model's path from there, it gives the check of the model with one of
 * the configurations beside it, which answers with the checker's exit code and output. A check keeps one thread busy.
 *
 * The program is run by its name, which `npm run` and `npx` put on the `PATH`, and never
 * through `npx`: that reads the manifest of every workspace, so a change to any of them
 * would run each model check again instead of taking it from the cache of task results.
 */
export const modelCheckOf = (suiteFolder: string, model: string) => {
  return Effect.fnUntraced(function* (configuration: string) {
    const path = yield* Path.Path;
    const modelFile = path.join(suiteFolder, model);
    const models = path.dirname(modelFile);

    return yield* runProcess(
      ChildProcess.make('everystate', ['-config', path.join(models, configuration), modelFile], {
        cwd: models,
        forceKillAfter: PROCESS_GRACE,
        stdin: 'ignore',
      }),
    );
  });
};
