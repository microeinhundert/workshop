import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import { Array, Context, Duration, Effect, Function, Layer, Option, pipe, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { wordsOfPath } from '#src/shared/lib/words-of-path.ts';
import { SealBroken, SealUnchecked } from '#src/shared/model/seal-failures.ts';

/**
 * The Mac's own program for the seal of an app: the signature over every file of it.
 */
const CODESIGN = '/usr/bin/codesign';

/**
 * How long the program may take: a check reads every byte of an app of gigabytes.
 */
const SEAL_DEADLINE = Duration.minutes(10);

/**
 * The seal of an app of macOS.
 */
interface AppSealPort {
  /**
   * Checks the seal of an app and of everything inside it, by the path of the app.
   * It fails where the seal does not hold, and where it could not be checked.
   */
  readonly check: (app: string) => Effect.Effect<void, SealBroken | SealUnchecked>;
  /**
   * The code hash of an app, by the path of the app: forty hexadecimal digits that no other build has, by which a Mac
   * knows an app without a certificate again. It says nothing of whether the seal holds.
   */
  readonly codeHashOf: (app: string) => Effect.Effect<string, SealBroken | SealUnchecked>;
}

/**
 * Has the Mac look at the seal of an app, and gives what its program prints of it, which is all on its error stream.
 */
const askOfSeal = Effect.fnUntraced(function* (options: readonly string[], app: string) {
  const codesign = ChildProcess.make(CODESIGN, [...options, app], {
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });

  const { exitCode, stderr } = yield* runBoundedProcess(codesign, SEAL_DEADLINE).pipe(
    Effect.mapError(({ message }) => {
      return SealUnchecked.make({
        message: `${CODESIGN} ${message}`,
      });
    }),
  );

  if (exitCode !== 0) {
    return yield* SealBroken.make({
      message: Option.getOrElse(wordsOfPath(app, stderr), Function.constant(`${CODESIGN} refuses it`)),
    });
  }

  return stderr;
});

/**
 * Has the Mac check the seal of an app.
 */
const checkSeal = Effect.fn('AppSeal.checkSeal')(function* (app: string) {
  yield* askOfSeal(['--verify', '--deep', '--strict'], app);
});

/**
 * Has the Mac tell the code hash of an app, which stands in a line of its own among all it knows of the seal.
 */
const readCodeHash = Effect.fn('AppSeal.readCodeHash')(function* (app: string) {
  const printed = yield* askOfSeal(['--display', '--verbose=4'], app);

  const hash = pipe(printed, String.match(/(?<=^CDHash=)[0-9a-f]{40}$/mu), Option.flatMap(Array.head));

  return yield* Effect.fromOption(hash, () => {
    return SealUnchecked.make({
      message: `${CODESIGN} names no code hash`,
    });
  });
});

/**
 * The seal of an app of macOS, which only a Mac can check.
 */
export class AppSeal extends Context.Service<AppSeal, AppSealPort>()('@microeinhundert/updates/shared/api/app-seal/AppSeal') {
  static readonly layerNoDeps = Layer.effect(
    this,
    Effect.map(ChildProcessSpawner.ChildProcessSpawner, (spawner) => {
      return this.of({
        check: (app) => {
          return Effect.provideService(checkSeal(app), ChildProcessSpawner.ChildProcessSpawner, spawner);
        },
        codeHashOf: (app) => {
          return Effect.provideService(readCodeHash(app), ChildProcessSpawner.ChildProcessSpawner, spawner);
        },
      });
    }),
  );
}
