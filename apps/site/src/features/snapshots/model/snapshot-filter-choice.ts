import type { SnapshotFilterName } from '#src/shared/model/snapshot-query.ts';

/**
 * One choice of a filter: the value its address carries, empty for no value, and how it reads.
 */
export interface SnapshotFilterOption {
  readonly label: string;
  readonly value: string;
}

/**
 * A filter the sidebar offers as a list of choices: its name, its label and its choices, in the order it shows them.
 */
export interface SnapshotFilterChoice {
  readonly label: string;
  readonly name: SnapshotFilterName;
  readonly options: readonly SnapshotFilterOption[];
}
