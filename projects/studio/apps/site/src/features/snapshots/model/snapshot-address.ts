import { type SnapshotId, SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Data, Function, Option, Schema, String } from 'effect';

/**
 * What a page address's `?snapshot=` names: nothing, the snapshot of a well-formed ID, which the lightbox opens, or text
 * that is no snapshot ID, which the page tells the person about instead of opening anything.
 */
export type SnapshotAddress = Data.TaggedEnum<{
  readonly Malformed: {
    readonly text: string;
  };
  readonly Named: {
    readonly id: SnapshotId;
  };
  readonly None: {
    readonly [Key in never]: never;
  };
}>;

/**
 * Constructors and matchers of {@link SnapshotAddress}.
 */
export const SNAPSHOT_ADDRESS = Data.taggedEnum<SnapshotAddress>();

/**
 * Reads text as a snapshot ID, none when it is none.
 */
const decodeSnapshotId = Schema.decodeOption(SnapshotIdSchema);

/**
 * What the page address's `?snapshot=` names: a pasted ID opens its snapshot, whatever space surrounds it, whether or
 * not the gallery holds it; text that is no ID is malformed; an address without it names nothing.
 */
export const snapshotAddress = (named: string | undefined): SnapshotAddress => {
  return Option.match(Option.fromUndefinedOr(named), {
    onNone: Function.constant(SNAPSHOT_ADDRESS.None()),
    onSome: (text) => {
      return Option.match(decodeSnapshotId(String.trim(text)), {
        onNone: () => {
          return SNAPSHOT_ADDRESS.Malformed({
            text,
          });
        },
        onSome: (id) => {
          return SNAPSHOT_ADDRESS.Named({
            id,
          });
        },
      });
    },
  });
};

/**
 * The snapshot an address opens, if it names one.
 */
export const namedSnapshotId = (address: SnapshotAddress): Option.Option<SnapshotId> => {
  return SNAPSHOT_ADDRESS.$match(address, {
    Malformed: Function.constant(Option.none()),
    Named: ({ id }) => {
      return Option.some(id);
    },
    None: Function.constant(Option.none()),
  });
};
