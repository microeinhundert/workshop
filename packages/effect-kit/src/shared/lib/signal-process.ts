// @node-only: runs or signals a child process, which only Node can.

import { Effect, Function, Match, Schema } from 'effect';

import { ProcessIdRefused } from '#src/shared/lib/process-failures.ts';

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
 * Whether an id names what is to be signalled: a whole number above 0 for a process, and above 1 for a group. The
 * system reads any other as another target ({@link ProcessIdRefused}).
 */
const isTargetId = ({ group, id }: ProcessSignalTarget) => {
  return Number.isSafeInteger(id) && id > (group ? 1 : 0);
};

/**
 * Signals the target, whose id names it ({@link isTargetId}).
 */
const signalled = (target: ProcessSignalTarget) => {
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

/**
 * Signals a process or a process group, without a `kill` subprocess. A group is signalled through its negative id, as
 * `kill -- -<id>` does; the leader of a group started by the spawner has the group's id (`ProcessRun.pid`). A target
 * that is gone and one that may not be signalled are outcomes the caller decides on, and only `'gone'` says the target
 * does not exist, so a caller that must not act on a live target treats `'refused'` as alive. It fails with
 * `ProcessIdRefused`, and signals nothing, for an id the system would take for another target, such as the caller's own
 * group. Like `runProcess` it runs only in Node.js, so the browser entry leaves it out.
 */
export const signalProcess = Effect.fnUntraced(function* (target: ProcessSignalTarget) {
  if (!isTargetId(target)) {
    return yield* ProcessIdRefused.make({
      id: target.id,
      message: `${target.id} is the id of no ${target.group ? 'process group' : 'process'} that can be signalled.`,
    });
  }

  return yield* signalled(target);
});
