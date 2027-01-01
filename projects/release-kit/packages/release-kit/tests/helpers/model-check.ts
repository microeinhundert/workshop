import { Duration } from 'effect';

/**
 * How long one model check may take; the largest configurations take under half
 * a minute alone, longer on a slow runner while other tasks run beside them.
 */
export const CHECK_TIMEOUT = Duration.toMillis(Duration.minutes(5));

/**
 * A configuration that switches one design choice off, or drops the assumption, and the promise it breaks.
 */
export interface BrokenVariant {
  readonly configuration: string;
  readonly exitCode: number;
  readonly report: string;
  readonly title: string;
}
