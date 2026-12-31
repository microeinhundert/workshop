import { Folded } from '@microeinhundert/flow-map/parts';
import { Array } from 'effect';
import type { ReactElement } from 'react';

import { EntryList } from '#src/shared/ui/entry-list.tsx';

/**
 * What is seen of a list at once.
 */
const SHOWN_COUNT = 5;

/**
 * Props of {@link ShortenedList}: its entries, each an element of a list, the newest first.
 */
interface ShortenedListProps {
  readonly entries: readonly ReactElement[];
}

/**
 * Shows the newest entries, and the others at a press.
 */
export const ShortenedList = ({ entries }: ShortenedListProps): ReactElement => {
  const earlier = Array.drop(entries, SHOWN_COUNT);

  return (
    <>
      <EntryList entries={Array.take(entries, SHOWN_COUNT)} isOrdered={false} />
      {Array.isReadonlyArrayNonEmpty(earlier) && (
        <Folded label="Show earlier">
          <EntryList entries={earlier} isOrdered={false} />
        </Folded>
      )}
    </>
  );
};
