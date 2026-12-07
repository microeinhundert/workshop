import { Schema } from 'effect';

/**
 * A process id: a positive safe integer, the one form every process id the kit reads or writes takes (a lock file, a
 * run id, a PID file, `sh`'s output). 0 and the negative ids name no process; for `kill` they name a group.
 */
export const PidSchema = Schema.Int.check(Schema.isGreaterThan(0));
