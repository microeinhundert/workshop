import { Schema } from 'effect';

/**
 * The name of a capture, which the engine writes as `Saved/Agent/<name>.png` beside its `.json` and `.perf.json`: the
 * characters the engine keeps in such a file name (letters, digits, `_`, `.` and `-`), so the name it writes is the one
 * asked for.
 */
export const CaptureName = Schema.String.check(
  Schema.isPattern(/^[\w.-]+$/u, {
    expected: 'a name of letters, digits, _, . and - alone',
  }),
);

/**
 * The capture a command line names none for: the view from the front of the hall.
 */
export const DEFAULT_CAPTURE_NAME = 'front';
