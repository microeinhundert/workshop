import { Context, Duration, Function } from 'effect';

/**
 * How long a change from an app to its newer Version may take, and what opens an app.
 */
export interface HandOverMeansValue {
  /**
   * How long the new app may take to confirm that it works, until the old one is put back.
   */
  readonly confirming: Duration.Duration;
  /**
   * How long no process of the new app may be seen before it counts as ended. The Mac takes a moment to start one.
   */
  readonly ended: Duration.Duration;
  /**
   * The program that opens an app: it is told `-n`, for a new process of it, and the app.
   */
  readonly opener: string;
  /**
   * The age of a record from which on nothing can be at work on it: more than the script takes with everything it waits
   * for.
   */
  readonly overdue: Duration.Duration;
  /**
   * How long the app that quits may take to end. The change is given up where it takes longer.
   */
  readonly quitting: Duration.Duration;
  /**
   * How long an app that starts waits for the script to move the apps, which it does in a moment, and in ten seconds
   * where it has to end one that hangs.
   */
  readonly settling: Duration.Duration;
}

/**
 * How long a change from an app to its newer Version may take, and what opens an app. Only a test sets other ones.
 */
export const HandOverMeans = Context.Reference<HandOverMeansValue>('@microeinhundert/updates/features/app-update/model/hand-over-means/HandOverMeans', {
  defaultValue: Function.constant({
    confirming: Duration.seconds(60),
    ended: Duration.seconds(5),
    opener: '/usr/bin/open',
    overdue: Duration.minutes(3),
    quitting: Duration.seconds(30),
    settling: Duration.seconds(20),
  }),
});
