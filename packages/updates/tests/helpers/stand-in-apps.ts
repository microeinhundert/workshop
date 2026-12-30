import { absentWhenMissing, LookupTable, PROCESS_GRACE, runProcess, unindent } from '@microeinhundert/effect-kit';
import { type FileTree, inRealTime, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Array, Deferred, Duration, Effect, Fiber, FileSystem, Option, Path, pipe, Schedule, String, Struct } from 'effect';
import { ChildProcess } from 'effect/process';

import { manifestFile } from '#tests/helpers/bundled-manifest.ts';
import { EDITOR } from '#tests/helpers/example-products.ts';

/**
 * What a stand-in for an app does once it is opened, as a real one may:
 *
 * - `confirms`: it says that it works, as an app does once its page has answered, and runs on for a moment.
 * - `crashes`: it ends with a fault after a moment.
 * - `crashes-at-once`: it ends with a fault, too soon for anyone to see it run.
 * - `hangs`: it runs on and says nothing.
 * - `starts-late`: it confirms, but the Mac takes {@link LATE} to start it. It goes
 *   at once while another one runs, as one does that finds the lock of its app taken.
 * - `works`: it runs on for a moment, and has nothing to confirm.
 */
export type StandInManner = 'confirms' | 'crashes' | 'crashes-at-once' | 'hangs' | 'starts-late' | 'works';

/**
 * How many seconds the Mac takes to start an app that starts late, each time.
 */
const LATE = 3;

/**
 * The file that is beside the folder of the record while an app runs that has the lock.
 */
export const LOCK_NAME = 'lock';

/**
 * What an app does that works: it renames the record.
 */
const CONFIRMS = 'mv "$1/trial.json" "$1/confirmed.json"\nsleep 1\n';

/**
 * What a stand-in runs, by what it does. It is told the folder of the record.
 */
const MANNERS = LookupTable.make<StandInManner, string>({
  confirms: CONFIRMS,
  crashes: 'sleep 1\nexit 1\n',
  'crashes-at-once': 'exit 1\n',
  hangs: 'rounds=0\nwhile [ "$rounds" -lt 150 ]; do sleep 0.2; rounds=$((rounds + 1)); done\n',
  'starts-late': `[ -e "$1/../${LOCK_NAME}" ] && exit 0\n${CONFIRMS}`,
  works: 'sleep 1\n',
});

/**
 * How many seconds the Mac takes to start a stand-in.
 */
const latenessOf = (manner: StandInManner) => {
  if (manner !== 'starts-late') {
    return 0;
  }

  return LATE;
};

/**
 * What takes the place of the Mac's own `open`: it writes down which build it opens and what else it was told, starts
 * its program in the background, late where the app says so, and answers 0 whatever becomes of it, as the Mac's does.
 */
const OPENER = unindent`
  [ "$1" = -n ] || exit 64
  here=\${0%/*}
  cat "$2/Contents/build" >>"$here/opened"
  (shift 2 && echo "$*") >>"$here/told"
  {
    sleep "$(cat "$2/Contents/late")"
    exec "$2/Contents/MacOS/Editor" "$2/Contents/Resources/run" "$here/kept/hand-over"
  } </dev/null >/dev/null 2>&1 &
  exit 0
`;

/**
 * The names the places of a test have: a script that forgets a quote somewhere breaks on them.
 */
const APPLICATIONS = 'Ada\'s "big" Apps *';

/**
 * Where a stand-in for an app and everything around it lies.
 */
export interface StandInPlaces {
  /**
   * Where the old app waits while a newer one is in its place.
   */
  readonly aside: string;
  /**
   * The app, where it is opened from.
   */
  readonly bundle: string;
  /**
   * The folder of the update, which holds the record, the old app that waits and the newer one.
   */
  readonly folder: string;
  /**
   * What opens an app.
   */
  readonly opener: string;
  /**
   * The folder of the record of a change.
   */
  readonly record: string;
  /**
   * The folder that holds all the others, which is the test's own.
   */
  readonly root: string;
  /**
   * The newer app that was fetched.
   */
  readonly staged: string;
}

/**
 * Puts a stand-in for an app at a path. Its program is the shell under the
 * app's own name, so that the system lists it as a program of the app.
 */
export const putStandIn = Effect.fnUntraced(function* (app: string, build: string, manner: StandInManner) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const name = path.basename(app);
  const programs = path.join(app, 'Contents', 'MacOS');

  const files: FileTree = {
    [`${name}/Contents/build`]: `${build}\n`,
    [`${name}/Contents/late`]: `${latenessOf(manner)}\n`,
    [`${name}/Contents/Resources/run`]: MANNERS.get(manner),
  };

  const manifest = yield* manifestFile(name, {
    identifier: Option.some(EDITOR.identifier),
    minimumSystem: Option.some('13.0'),
    version: Option.some(build),
  });

  yield* writeFiles(path.dirname(app), Struct.assign(files, manifest));
  yield* fileSystem.makeDirectory(programs, {
    recursive: true,
  });
  yield* fileSystem.symlink('/bin/sh', path.join(programs, 'Editor'));
});

/**
 * Whether anything still runs from an app.
 */
export const runsFrom = Effect.fnUntraced(function* (app: string) {
  const { stdout } = yield* runProcess(
    ChildProcess.make('ps', ['-axww', '-o', 'args='], {
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  return String.includes(stdout, `${app}/Contents/MacOS/Editor`);
});

/**
 * Ends what still runs of all that a test started in its folder, which every
 * command of it names. The opener, the script of a change and the apps go on
 * without the test, and one that still writes keeps the folder from being removed.
 */
const endAll = (root: string) => {
  return runProcess(
    ChildProcess.make('pkill', ['-KILL', '-f', root], {
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.repeat({
      schedule: Schedule.spaced(Duration.millis(20)),
      // It answers 0 as long as it found one to end.
      while: ({ exitCode }) => {
        return exitCode === 0;
      },
    }),
    inRealTime('ending what a test started in its folder', Duration.seconds(20)),
    Effect.orDie,
  );
};

/**
 * Where the app of a test, a newer one beside it and the record of the
 * change lie, with nothing there yet but the folders and what opens an app.
 */
export const standInPlaces = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    [`${APPLICATIONS}/Other.app/Contents/build`]: 'another app\n',
    'kept/other.txt': 'something else\n',
    open: `#!/bin/sh\n${OPENER}`,
  });

  yield* Effect.addFinalizer(() => {
    return endAll(root);
  });

  const folder = path.join(root, 'kept');

  const places: StandInPlaces = {
    aside: path.join(folder, 'aside', EDITOR.bundle),
    bundle: path.join(root, APPLICATIONS, EDITOR.bundle),
    folder,
    opener: path.join(root, 'open'),
    record: path.join(folder, 'hand-over'),
    root,
    staged: path.join(folder, 'versions', '1.5.0', 'content', EDITOR.bundle),
  };

  yield* fileSystem.chmod(places.opener, 0o755);
  yield* fileSystem.makeDirectory(path.dirname(places.aside));
  yield* fileSystem.makeDirectory(places.record);

  return places;
});

/**
 * The build that lies at a path, none where no app does.
 */
export const buildAt = Effect.fnUntraced(function* (app: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const build = yield* absentWhenMissing(fileSystem.readFileString(`${app}/Contents/build`));

  return Option.map(build, String.trim);
});

/**
 * Which build lies in each place.
 */
export const buildsOf = ({ aside, bundle, staged }: StandInPlaces) => {
  return Effect.all(
    {
      aside: buildAt(aside),
      bundle: buildAt(bundle),
      staged: buildAt(staged),
    },
    {
      concurrency: 'unbounded',
    },
  );
};

/**
 * The names of the record, one for the stage it is at, or none.
 */
export const recordsOf = Effect.fnUntraced(function* ({ record }: StandInPlaces) {
  const fileSystem = yield* FileSystem.FileSystem;
  const names = yield* absentWhenMissing(fileSystem.readDirectory(record));

  return Option.getOrElse(names, Array.empty<string>);
});

/**
 * The lines what opens an app has written into this file, one for each time, none where it opened
 * nothing. A line without its end is still being written: the shell makes the file before the line.
 */
const writtenByOpener = (name: string) => {
  return Effect.fnUntraced(function* ({ root }: StandInPlaces) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const written = yield* absentWhenMissing(fileSystem.readFileString(path.join(root, name)));

    return pipe(
      written,
      Option.map((text) => {
        return Array.dropRight(String.split(text, '\n'), 1);
      }),
      Option.getOrElse(Array.empty<string>),
    );
  });
};

/**
 * The builds that were opened, in order.
 */
export const openedBuilds = writtenByOpener('opened');

/**
 * What the Mac was told with each app to open, beside the app.
 */
export const toldWithOpened = writtenByOpener('told');

/**
 * A process that runs until it is told to end or the scope closes, as the
 * app that hands over does until it has quit: gives its id and what ends it.
 */
export const runningApp = Effect.gen(function* () {
  const started = yield* Deferred.make<number>();

  const app = ChildProcess.make('sleep', ['30'], {
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });

  const running = yield* Effect.forkScoped(
    runProcess(app, (pid) => {
      return Deferred.succeed(started, pid);
    }),
  );

  return {
    pid: yield* Deferred.await(started),
    quit: Fiber.interrupt(running),
  };
});
