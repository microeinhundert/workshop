import { Context, Duration, Function } from 'effect';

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
   * The program that copies an app, with its options: it is told the app and the path of the copy
   * after them. The copy has every file of the app, but not the mark of a download, for which macOS
   * would open it from a place of its own too. `ditto` leaves that mark out only together with all
   * others, which an app needs none of: where its seal does, the copy does not pass for whole.
   */
  readonly copier: {
    readonly options: readonly string[];
    readonly program: string;
  };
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
 * How long a change from an app to its newer Version may take,
 * and what opens and copies an app. Only a test sets other ones.
 */
export const HandOverMeans = Context.Reference<HandOverMeansValue>('@microeinhundert/updates/features/app-update/model/hand-over-means/HandOverMeans', {
  defaultValue: Function.constant({
    asking: Duration.seconds(3),
    confirming: Duration.seconds(60),
    copier: {
      options: ['--norsrc', '--noextattr', '--noqtn'],
      program: '/usr/bin/ditto',
    },
    ended: Duration.seconds(5),
    opener: '/usr/bin/open',
    overdue: Duration.minutes(3),
    quitting: Duration.seconds(30),
    settling: Duration.seconds(20),
  }),
});
