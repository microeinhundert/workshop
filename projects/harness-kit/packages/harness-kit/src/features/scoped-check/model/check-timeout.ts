import { Duration } from 'effect';

/**
 * How long a stop check that runs the project's own commands may take by default, below Claude Code's ten minutes for a
 * hook; an entry's `timeoutMillis` changes it.
 */
export const CHECK_TIMEOUT = Duration.minutes(5);
