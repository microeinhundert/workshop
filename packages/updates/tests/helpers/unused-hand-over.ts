import { Duration, Effect } from 'effect';

import { HandOverMeans } from '#src/features/app-update/model/hand-over-means.ts';
import { plainCopier } from '#tests/helpers/plain-copier.ts';

/**
 * The means of a change that comes to nothing: the test that begins it runs on, so the script
 * that waits for its end gives it up after a moment, in which the test finds its record, and
 * what would open an app opens none. What copies an app is a program every machine has.
 */
const UNUSED_MEANS: typeof HandOverMeans.Service = {
  asking: Duration.seconds(1),
  confirming: Duration.seconds(1),
  copier: plainCopier,
  ended: Duration.seconds(1),
  opener: '/bin/echo',
  overdue: Duration.minutes(3),
  quitting: Duration.seconds(5),
  settling: Duration.seconds(1),
};

/**
 * Has every change of an app that is begun meanwhile come to
 * nothing, since what begins it is a test and no app that quits.
 */
export const withUnusedHandOver = Effect.provideService(HandOverMeans, UNUSED_MEANS);
