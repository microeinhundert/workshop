// @node-only: runs or signals a child process, which only Node can.

import { Effect, Function, Match, Schema } from 'effect';

/**
 * The part of Node's `process` global this module reads. The package's sources are type-checked without Node's types,
 * since all but the modules that run a process also run in a browser or a Worker.
 */
declare const process: {
  readonly kill: (id: number, signal: number | string) => true;
};

/**
 * What to signal: the process with the given id, or the process group it leads, with a signal or with the `'probe'`,
 * which sends none and only finds out whether the target exists.
 */
export interface ProcessSignalTarget {
  /**
   * Whether to signal the process group the process leads instead of the process alone.
   */
  readonly group: boolean;
  readonly id: number;
  readonly signal: 'probe' | 'SIGKILL' | 'SIGTERM';
}

/**
 * What became of a signal: `'delivered'` (the target exists and was signalled), `'gone'` (no such process or group), or
 * `'refused'` (any other failure, such as a missing permission, which leaves the target possibly alive).
 */
export type ProcessSignalOutcome = 'delivered' | 'gone' | 'refused';

/**
 * Whether a failure of `process.kill` says that the target does not exist (`ESRCH`).
 */
const isNoSuchProcess = Schema.is(
  Schema.Struct({
    code: Schema.Literal('ESRCH'),
  }),
);

/**
 * The id `process.kill` takes: the negative id for a group.
 */
const targetOf = ({ group, id }: ProcessSignalTarget) => {
  if (group) {
    return -id;
  }

  return id;
};

/**
 * The signal `process.kill` takes: `0` for the probe, which sends nothing.
 */
const signalOf = ({ signal }: ProcessSignalTarget) => {
  return Match.value(signal).pipe(
    Match.when('probe', Function.constant(0)),
    Match.orElse((name) => {
      return name;
    }),
  );
};

/**
 * Signals a process or a process group, without a `kill` subprocess. A group is signalled through its negative id, as
 * `kill -- -<id>` does; the leader of a group started by the spawner has the group's id (`ProcessRun.pid`). Never fails:
 * a target that is gone and one that may not be signalled are outcomes the caller decides on, and only `'gone'` says the
 * target does not exist, so a caller that must not act on a live target treats `'refused'` as alive. Like `runProcess`
 * it runs only in Node.js, so the browser entry leaves it out.
 */
export const signalProcess = (target: ProcessSignalTarget) => {
  return Effect.try({
    catch: (error) => {
      return Match.value(error).pipe(Match.when(isNoSuchProcess, Function.constant<ProcessSignalOutcome>('gone')), Match.orElse(Function.constant<ProcessSignalOutcome>('refused')));
    },
    try: () => {
      return process.kill(targetOf(target), signalOf(target));
    },
  }).pipe(
    Effect.match({
      onFailure: Function.identity,
      onSuccess: Function.constant<ProcessSignalOutcome>('delivered'),
    }),
  );
};
