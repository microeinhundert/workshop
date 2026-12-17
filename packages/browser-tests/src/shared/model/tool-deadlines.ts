import { Duration } from 'effect';

/**
 * The deadline of a tool that reads and answers at once (`git`, `ps`, a Playwright dry run): none of them takes a
 * minute unless it hangs.
 */
export const QUICK_TOOL = Duration.minutes(1);

/**
 * The deadline of a tool that talks to GitHub (`gh`), which may upload a recording of several megabytes.
 */
export const REMOTE_TOOL = Duration.minutes(5);
