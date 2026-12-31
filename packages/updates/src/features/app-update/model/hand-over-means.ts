import { PROCESS_GRACE } from '@microeinhundert/effect-kit';
import { Context, Duration, Function, Tuple } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * How long a change from an app to its newer Version may take, and what opens and copies an app.
 */
interface HandOverMeansValue {
  /**
   * How long an app that starts waits for the source to say whether a newer Version that is ready was taken back. A
   * person waits for the window meanwhile, so it is far less than a look has.
   */
  readonly asking: Duration.Duration;
  /**
   * How long the new app may take to confirm that it works, until the old one is put back.
   */
  readonly confirming: Duration.Duration;
  /**
   * The command that copies an app to a path. The copy has every file of the app, but not the
   * mark of a download, for which macOS would open it from a place of its own too.
   */
  readonly copier: (app: string, copy: string) => ChildProcess.Command;
  /**
   * How long no process of the new app may be seen before it counts as ended, once one was. Until then only
   * {@link confirming} bounds the wait, since the Mac may take its time to start one.
   */
  readonly ended: Duration.Duration;
  /**
   * The program that opens an app: it is told `-n`, for a new process of it, the app,
   * and behind `--args` the words the app is to start with, where there are any.
   */
  readonly opener: string;
  /**
   * The age of a record from which on nothing can be at work on
   * it: more than the script takes with everything it waits for.
   */
  readonly overdue: Duration.Duration;
  /**
   * How long the app that quits may take to end. The change is given up where it takes longer.
   */
  readonly quitting: Duration.Duration;
  /**
   * How long an app that starts waits for the script to move the apps, which it
   * does in a moment, and in ten seconds where it has to end one that hangs.
   */
  readonly settling: Duration.Duration;
}

/**
 * The program of macOS that copies an app with all that belongs to it.
 */
const DITTO = '/usr/bin/ditto';

/**
 * Has `ditto` leave out the mark of a download, which it does only together with all others. An
 * app needs none of them: where its seal does, the copy does not pass for whole.
 */
const WITHOUT_MARKS = Tuple.make('--norsrc', '--noextattr', '--noqtn');

/**
 * Copies an app through a pipe, as an archive that one `ditto` packs and another unpacks.
 * Since macOS 27 the system marks every file that is copied from a marked one, whatever
 * the program that copies is told; a file written from a pipe is a new one to it.
 *
 * The exit code and the words are those of the unpacking alone. It fails where the app is not there or cannot be read,
 * and what it might let pass is found by the look at the copy's seal and code hash, before the copy takes its place.
 */
const copyUnmarked = (app: string, copy: string) => {
  const packing = ChildProcess.make(DITTO, ['-c', ...WITHOUT_MARKS, app, '-'], {
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });

  return ChildProcess.pipeTo(
    packing,
    ChildProcess.make(DITTO, ['-x', ...WITHOUT_MARKS, '-', copy], {
      forceKillAfter: PROCESS_GRACE,
    }),
  );
};

/**
 * How long a change from an app to its newer Version may take,
 * and what opens and copies an app. Only a test sets other ones.
 */
export const HandOverMeans = Context.Reference<HandOverMeansValue>('@microeinhundert/updates/features/app-update/model/hand-over-means/HandOverMeans', {
  defaultValue: Function.constant({
    asking: Duration.seconds(3),
    confirming: Duration.seconds(60),
    copier: copyUnmarked,
    ended: Duration.seconds(5),
    opener: '/usr/bin/open',
    overdue: Duration.minutes(3),
    quitting: Duration.seconds(30),
    settling: Duration.seconds(20),
  }),
});
