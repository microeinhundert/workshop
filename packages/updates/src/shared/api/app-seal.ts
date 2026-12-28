import { runBoundedProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Array, Context, Duration, Effect, Layer, Option, pipe, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { SealBroken, SealUnchecked } from '#src/shared/model/seal-failures.ts';

/**
 * The Mac's own program for the seal of an app: the signature over every file of it.
 */
const CODESIGN = '/usr/bin/codesign';

/**
 * How long a check may take: it reads every byte of an app of gigabytes.
 */
const CHECKING_DEADLINE = Duration.minutes(10);

/**
 * The seal of an app of macOS.
 */
interface AppSealPort {
  /**
   * Checks the seal of an app and of everything inside it, by the path of the app. It fails where the seal does not
   * hold, and where it could not be checked.
   */
  readonly check: (app: string) => Effect.Effect<void, SealBroken | SealUnchecked>;
}

/**
 * What the program says of an app in its first line, which begins with the path of the app.
 */
const verdictOf = (app: string, printed: string) => {
  return pipe(
    String.split(printed, '\n'),
    Array.headNonEmpty,
    String.replace(`${app}: `, ''),
    Option.liftPredicate(String.isNonEmpty),
    Option.getOrElse(() => {
      return `${CODESIGN} refuses it`;
    }),
  );
};

/**
 * Has the Mac check the seal of an app.
 */
const checkSeal = Effect.fn('AppSeal.checkSeal')(function* (app: string) {
  const codesign = ChildProcess.make(CODESIGN, ['--verify', '--deep', '--strict', app], {
    forceKillAfter: WRITE_GRACE,
    stdin: 'ignore',
  });

  const { exitCode, stderr } = yield* runBoundedProcess(codesign, CHECKING_DEADLINE).pipe(
    Effect.mapError(({ message }) => {
      return SealUnchecked.make({
        message: `${CODESIGN} ${message}`,
      });
    }),
  );

  if (exitCode !== 0) {
    return yield* SealBroken.make({
      message: verdictOf(app, stderr),
    });
  }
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
      });
    }),
  );
}
