import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The folder of the TLA+ models, from this file's folder (tests/helpers).
 */
const MODELS = ['..', '..', 'tooling', 'models'];

/**
 * How long one model check may take; the largest configuration explores about 1 790 000 distinct states in a minute or
 * two, longer while other suites run beside it.
 */
export const CHECK_TIMEOUT = Duration.toMillis(Duration.minutes(5));

/**
 * A configuration that switches one design choice off, or drops the assumption, and the promise it breaks.
 */
export interface BrokenVariant {
  readonly configuration: string;
  readonly exitCode: number;
  readonly report: string;
  readonly title: string;
}

/**
 * The exit code and output of `everystate` on a model of the folder with one of its configurations.
 */
export const modelCheck = Effect.fnUntraced(function* (model: string, configuration: string) {
  const path = yield* Path.Path;
  const models = path.join(import.meta.dirname, ...MODELS);

  return yield* runProcess(
    ChildProcess.make('npx', ['--no-install', 'everystate', '-workers', 'auto', '-config', path.join(models, configuration), path.join(models, model)], {
      cwd: models,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
});
