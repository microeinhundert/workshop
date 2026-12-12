import { runProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';
import { ChildProcess } from 'effect/process';

import { packEnvironment } from '#src/shared/lib/pack-environment.ts';
import { PackFailed } from '#src/shared/model/pack-failures.ts';

/**
 * Bundles the package's entries into the given folder with `vp pack`, its output written to the build's own, as it
 * comes, and fails unless it exits 0.
 */
export const pack = Effect.fn('pack')(function* (packageRoot: string, folder: string) {
  const environment = yield* packEnvironment(packageRoot);

  const ended = yield* runProcess(
    ChildProcess.make('vp', ['pack', '--out-dir', folder], {
      cwd: packageRoot,
      env: environment,
      extendEnv: true,
      forceKillAfter: WRITE_GRACE,
      stderr: 'inherit',
      stdin: 'ignore',
      stdout: 'inherit',
    }),
  ).pipe(
    Effect.mapError((error) => {
      return PackFailed.make({
        message: `vp pack could not run: ${error.message}`,
      });
    }),
  );

  if (ended.exitCode !== 0) {
    return yield* PackFailed.make({
      message: `vp pack exited ${ended.exitCode}; its output is above.`,
    });
  }

  return ended;
});
