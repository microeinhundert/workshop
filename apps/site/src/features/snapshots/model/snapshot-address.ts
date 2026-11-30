import { type SnapshotId, SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { Option, Schema, String } from 'effect';

/**
 * What a page address's `?snapshot=` names: the snapshot it opens (`id`), and the text that is no snapshot ID when it
 * holds one (`malformed`), which the page tells the person about instead of opening anything.
 */
export interface SnapshotAddress {
  readonly id: Option.Option<SnapshotId>;
  readonly malformed: Option.Option<string>;
}

/**
 * Reads text as a snapshot ID, none when it is none.
 */
const decodeSnapshotId = Schema.decodeOption(SnapshotIdSchema);

/**
 * What the page address's `?snapshot=` names: a pasted ID opens its snapshot, whatever space surrounds it, whether or
 * not the gallery holds it; text that is no ID is malformed; an address without it names nothing.
 */
export const snapshotAddress = (named: string | undefined): SnapshotAddress => {
  const text = Option.map(Option.fromUndefinedOr(named), String.trim);
  const id = Option.flatMap(text, decodeSnapshotId);

  return {
    id,
    malformed: Option.filter(Option.fromUndefinedOr(named), () => {
      return Option.isNone(id) && Option.isSome(text);
    }),
  };
};
