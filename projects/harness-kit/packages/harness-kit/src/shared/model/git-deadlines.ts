import { Duration } from 'effect';

/**
 * How long one git command that reads a working copy may take.
 */
export const GIT_READ_DEADLINE = Duration.seconds(10);
