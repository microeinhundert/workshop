import { DETACHED_START_SCRIPT, PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { inRealTime, writeFiles } from '@microeinhundert/test-kit';
import { Deferred, Duration, Effect, FileSystem, Option, Path, Struct } from 'effect';
import { ChildProcess } from 'effect/process';

import { HAND_OVER_SCRIPT } from '#src/features/app-update/api/hand-over-script.ts';
import { recordName } from '#src/features/app-update/model/hand-over-stage.ts';
import { LOCK_NAME, putStandIn, runningApp, type StandInManner, type StandInPlaces, standInPlaces } from '#tests/helpers/stand-in-apps.ts';

/**
 * What the script is told beside where everything lies: the process of the old
 * app, and in seconds how long it waits for it to end, for the new one to confirm,
 * and for one that no longer runs to turn up again. They are short in a test.
 */
const TIMES = {
  confirming: '2',
  ended: '1',
  quitting: '2',
};

/**
 * How long a test may take: the script waits for whole seconds, and longer while other suites run beside it.
 */
export const SCRIPT_TIMEOUT = Duration.toMillis(Duration.seconds(60));

/**
 * An app and a newer one beside it, the old one's process and the record it wrote before it began to quit.
 */
export interface BegunRun {
  readonly old: Effect.Success<typeof runningApp>;
  readonly places: StandInPlaces;
}

/**
 * Other words for the script than its own.
 */
export type OtherWords = Partial<{ readonly [Key in 'pid' | keyof StandInPlaces | keyof typeof TIMES]: string }>;

/**
 * What a script finds in its environment beside what the test itself has there.
 */
type Environment = { readonly [Key in string]: string };

/**
 * A hand-over that has begun, to a newer build of this manner.
 */
export const begunRun = Effect.fnUntraced(function* (manner: StandInManner) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const places = yield* standInPlaces;

  yield* putStandIn(places.bundle, '1.4.0', 'works');
  yield* putStandIn(places.staged, '1.5.0', manner);
  yield* fileSystem.writeFileString(path.join(places.record, recordName('awaited')), 'the record\n');

  const begun: BegunRun = {
    old: yield* runningApp,
    places,
  };

  return begun;
});

/**
 * Opens the old app from its place, waits until it runs and lets it for a few seconds, while no other one gets the
 * lock. Then it gives way: it ends, and has what is in its place then opened.
 */
export const openedOldApp = Effect.fnUntraced(function* ({ bundle, folder, opener, root }: StandInPlaces) {
  const path = yield* Path.Path;
  const started = yield* Deferred.make<number>();
  const lock = path.join(folder, LOCK_NAME);

  yield* writeFiles(root, {
    [`kept/${LOCK_NAME}`]: '',
    'give-way': `sleep 5\nrm "$1"\nset -- "$2" -n "$3"\n${DETACHED_START_SCRIPT}`,
  });

  yield* Effect.forkScoped(
    runProcess(
      ChildProcess.make(path.join(bundle, 'Contents', 'MacOS', 'Editor'), [path.join(root, 'give-way'), lock, opener, bundle], {
        // Else its end would stop what it opens, which `setsid` may not have taken out of its group yet.
        detached: false,
        forceKillAfter: PROCESS_GRACE,
        stdin: 'ignore',
      }),
      (pid) => {
        return Deferred.succeed(started, pid);
      },
    ),
  );
  yield* Deferred.await(started);
});

/**
 * The programs of a system that refuses to move an app from where the update keeps it into the folder of the apps, and
 * allows every other move: a folder that is looked at before the system's own.
 */
export const refusingSystem = Effect.fnUntraced(function* ({ bundle, root }: StandInPlaces) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const programs = path.join(root, 'refusing');

  yield* writeFiles(programs, {
    mv: '#!/bin/sh\n[ "$2" = "$REFUSED" ] && exit 1\nexec /bin/mv "$@"\n',
  });
  yield* fileSystem.chmod(path.join(programs, 'mv'), 0o755);

  return {
    PATH: `${programs}:/usr/bin:/bin`,
    REFUSED: bundle,
  };
});

/**
 * Runs one of the scripts to its end: gives its exit code.
 */
export const ranWith = (script: string, words: readonly string[], env: Environment = {}) => {
  return runProcess(
    ChildProcess.make('/bin/sh', ['-c', script, 'hand-over', ...words], {
      env,
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(Effect.map(Struct.get('exitCode')), inRealTime('the script of the hand-over', Duration.seconds(50)));
};

/**
 * Runs the script to its end, with other words than its own for some, and in another environment: gives its exit code.
 */
export const ranScript = ({ old, places }: BegunRun, others: OtherWords = {}, env?: Environment) => {
  const words = {
    ...places,
    ...TIMES,
    pid: `${old.pid}`,
    ...others,
  };

  return ranWith(HAND_OVER_SCRIPT, [words.pid, words.bundle, words.staged, words.aside, words.record, words.opener, words.quitting, words.confirming, words.ended], env);
};

/**
 * Runs the script to its end after the old app has quit.
 */
export const ranAfterQuit = Effect.fnUntraced(function* (begun: BegunRun, others?: OtherWords, env?: Environment) {
  yield* begun.old.quit;

  return yield* ranScript(begun, others, env);
});

/**
 * The builds as they lie before anything was moved, and after everything was moved back.
 */
export const UNCHANGED = {
  aside: Option.none(),
  bundle: Option.some('1.4.0'),
  staged: Option.some('1.5.0'),
};
