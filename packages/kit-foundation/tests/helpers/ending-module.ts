import { runProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * Runs a module of the given statements, which end their process with `exitProcess`: its exit code and what it printed.
 */
export const runModule = Effect.fnUntraced(function* (statements: string) {
  const path = yield* Path.Path;

  const folder = yield* temporaryDirectory({
    'ending.mjs': `import { exitProcess } from '${path.resolve(import.meta.dirname, '../../src/app/process-exit.ts')}';\n\n${statements}`,
  });

  return yield* runProcess(
    ChildProcess.make('node', [path.join(folder, 'ending.mjs')], {
      forceKillAfter: WRITE_GRACE,
      stdin: 'ignore',
    }),
  );
});
