import { Array, pipe } from 'effect';
import type { ReactElement } from 'react';

import { Folded } from '#src/shared/ui/folded.tsx';

import '#src/shared/ui/shortened-list.css';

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
      <ul className="shortened-list">{pipe(entries, Array.take(SHOWN_COUNT))}</ul>
      {Array.isReadonlyArrayNonEmpty(earlier) && (
        <Folded label="Show earlier">
          <ul className="shortened-list">{earlier}</ul>
        </Folded>
      )}
    </>
  );
};
