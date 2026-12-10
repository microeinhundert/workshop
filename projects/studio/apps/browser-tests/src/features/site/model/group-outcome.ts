import { LookupTable, type ProcessSignalOutcome } from '@microeinhundert/effect-kit';

/**
 * What became of the process group an entry names: no longer there, killed, not a dev server of this package (its id
 * was reused), still there for a reason `ps` hides, or there but answering only a refusal (`EPERM`) to its signals.
 */
export type GroupOutcome = 'foreign' | 'gone' | 'killed' | 'unknown' | 'unsignallable';

/**
 * The outcome for each answer to a `SIGKILL`.
 */
const OF_KILL = LookupTable.make<ProcessSignalOutcome, GroupOutcome>({
  delivered: 'killed',
  gone: 'gone',
  refused: 'unsignallable',
});

/**
 * What a `SIGKILL` sent to a group says of it: delivered means killed, `gone` means it left meanwhile, and a refusal
 * means it cannot be signalled by this run (on macOS a group of zombies answers `EPERM`), which no later run will
 * change.
 */
export const groupOutcomeOfKill = (outcome: ProcessSignalOutcome): GroupOutcome => {
  return OF_KILL.get(outcome);
};

/**
 * Whether the entry of a group stays for a later run to settle: only when its state is unknown. A group that cannot be
 * signalled is reported once and dropped, since every later run would meet the same answer.
 */
export const keepsEntry = (outcome: GroupOutcome): boolean => {
  return outcome === 'unknown';
};
