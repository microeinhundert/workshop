import { Array } from 'effect';
import type { ReactElement } from 'react';

import '#src/shared/ui/entry-list.css';

/**
 * Props of {@link EntryList}: its entries, each an element of a list.
 */
interface EntryListProps {
  readonly entries: readonly ReactElement[];
  /**
   * Whether the entries come one after another.
   */
  readonly isOrdered: boolean;
}

/**
 * Props of {@link TitledEntryList}.
 */
interface TitledEntryListProps extends EntryListProps {
  readonly title: string;
}

/**
 * Entries one under another.
 */
export const EntryList = ({ entries, isOrdered }: EntryListProps): ReactElement => {
  const List = isOrdered ? 'ol' : 'ul';

  return <List className="entry-list">{entries}</List>;
};

/**
 * Entries under a title of their own, or nothing where there is none.
 */
export const TitledEntryList = ({ entries, isOrdered, title }: TitledEntryListProps): null | ReactElement => {
  if (Array.isReadonlyArrayEmpty(entries)) {
    return null;
  }

  return (
    <>
      <h3 className="entry-list-title">{title}</h3>
      <EntryList entries={entries} isOrdered={isOrdered} />
    </>
  );
};
