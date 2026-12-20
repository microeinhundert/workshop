import { Schema } from 'effect';

/**
 * The name of a capture, which the engine writes as `Saved/Agent/<name>.png` beside its `.json` and `.perf.json`: the
 * characters the engine keeps in such a file name (letters, digits, `_`, `.` and `-`), so the name it writes is the one
 * asked for.
 */
export const CaptureName = Schema.String.check(
  Schema.isPattern(/^[\w.-]+$/u, {
    message: 'A capture name holds only letters, digits, _, . and -',
  }),
);

/**
 * The capture a command line names none for: the view from the front of the hall.
 */
export const DEFAULT_CAPTURE_NAME = 'front';
