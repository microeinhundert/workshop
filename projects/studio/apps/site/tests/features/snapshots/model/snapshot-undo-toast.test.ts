import { assert, describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Option } from 'effect';

import { rejectedSnapshotOf, undoRejectionToastId } from '#src/features/snapshots/model/snapshot-undo-toast.ts';

/**
 * A snapshot id.
 */
const ID = SnapshotIdSchema.make('commons:42');

describe('Undo rejection toast', () => {
  it('names the rejected snapshot in the id of its toast', () => {
    assert.deepStrictEqual(rejectedSnapshotOf(undoRejectionToastId(ID)), Option.some(ID));
  });

  it('names no snapshot for another toast or a malformed id', () => {
    assert.deepStrictEqual([rejectedSnapshotOf('upload'), rejectedSnapshotOf('snapshot-rejected:nope')], [Option.none(), Option.none()]);
  });
});
