import { Schema } from 'effect';

/**
 * When a stop check that judges more than the Touches of a session runs: `touched`, when the session holds a Touch (the
 * stop contract's default); `changed`, also when `git status` shows a changed file; `always`, at every stop.
 */
export const StopWhenSchema = Schema.Literals(['always', 'changed', 'touched']);

/**
 * When a stop check runs.
 */
export type StopWhen = typeof StopWhenSchema.Type;
