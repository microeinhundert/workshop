import { Duration } from 'effect';

/**
 * How long a stop check that runs the project's own commands may take by default,
 * below Claude Code's ten minutes for a hook; an entry's `timeoutMillis` changes it.
 */
export const CHECK_TIMEOUT = Duration.minutes(5);

/**
 * How much of its Policy's time a stop check keeps to end a command that runs too long and to answer.
 */
const ANSWERING_TIME = Duration.seconds(5);

/**
 * How long the commands of a stop check may run within the given timeout of its Policy: until shortly before it, so
 * the check itself says what did not finish before the dispatcher stops it, and half of a timeout too short for that.
 */
export const commandsTime = (timeout: Duration.Duration) => {
  return Duration.subtract(timeout, Duration.min(ANSWERING_TIME, Duration.times(timeout, 0.5)));
};

/**
 * What a message says of a command that was ended because the time was up,
 * with the time it had in whole seconds, or that had none left to start in.
 */
export const unfinishedText = (had: Duration.Duration) => {
  if (Duration.isZero(had)) {
    return 'was not started before the time was up';
  }

  return `did not finish in the ${Duration.format(Duration.seconds(Math.ceil(Duration.toSeconds(had))))} it had`;
};
