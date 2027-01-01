import type { ReactElement } from 'react';

import { EntryList } from '#src/shared/ui/entry-list.tsx';

import '#src/features/overview/ui/next-card.css';

/**
 * Props of {@link NextCard}: the one thing to do next, an element of a list.
 */
interface NextCardProps {
  readonly entry: ReactElement;
}

/**
 * The one thing that the owner does next, larger than it stands in its list.
 */
export const NextCard = ({ entry }: NextCardProps): ReactElement => {
  return (
    <div className="next-card">
      <EntryList entries={[entry]} isOrdered={false} />
    </div>
  );
};
