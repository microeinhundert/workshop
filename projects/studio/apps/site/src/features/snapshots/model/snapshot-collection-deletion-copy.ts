import type { SnapshotCollection } from '#src/features/snapshots/model/snapshot-collections.ts';
import { countedNoun } from '#src/shared/lib/counted-noun.ts';

/**
 * What the delete dialog of a collection says of what it deletes: the collection's snapshots go with it, the favorites
 * stay.
 */
export const collectionDeletionDescription = ({ name, size }: Pick<SnapshotCollection, 'name' | 'size'>) => {
  return `This deletes “${name}” and the ${countedNoun(size, 'snapshot')} listed in it. Snapshots you saved as favorites stay in your favorites.`;
};
