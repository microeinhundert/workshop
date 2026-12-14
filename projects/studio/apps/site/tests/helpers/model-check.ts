import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The folder of the TLA+ models, from this helper's folder (tests/helpers).
 */
const MODELS = ['..', '..', 'tooling', 'models'];

/**
 * How long one model check may take in milliseconds; the largest model has about 10 000 distinct states and is checked
 * in under a second, longer while other suites run beside it.
 */
export const CHECK_TIMEOUT = Duration.toMillis(Duration.seconds(120));

/**
 * The exit code and output of `everystate` on a model of `tooling/models/` with one of its configurations, both named
 * by their files.
 */
export const modelCheck = Effect.fnUntraced(function* (model: string, configuration: string) {
  const path = yield* Path.Path;
  const models = path.join(import.meta.dirname, ...MODELS);

  return yield* runProcess(
    ChildProcess.make('npx', ['--no-install', 'everystate', '-config', path.join(models, configuration), path.join(models, model)], {
      cwd: models,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
});
