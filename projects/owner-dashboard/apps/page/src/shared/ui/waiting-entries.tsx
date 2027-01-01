import { Detail } from '@microeinhundert/flow-map/parts';
import type { DocumentId } from '@microeinhundert/owner-dashboard-documents';
import { Array, Option } from 'effect';
import type { ReactElement } from 'react';

import { EntryList } from '#src/shared/ui/entry-list.tsx';

/**
 * Props of {@link WaitingEntries}: what waits for the owner, how each of it is shown, and which stands elsewhere.
 */
interface WaitingEntriesProps<Item> {
  /**
   * The one that stands at the top of the page, and so not here.
   */
  readonly elsewhere: Option.Option<DocumentId>;
  readonly entryFor: (item: Item) => ReactElement;
  /**
   * Whether the entries come one after another.
   */
  readonly isOrdered: boolean;
  readonly items: readonly Item[];
}

/**
 * What waits for the owner beside the one thing at the top of the page, or word that nothing else does.
 */
export const WaitingEntries = <
  Item extends {
    readonly id: DocumentId;
  },
>({
  elsewhere,
  entryFor,
  isOrdered,
  items,
}: WaitingEntriesProps<Item>): ReactElement => {
  const others = Array.filter(items, ({ id }) => {
    return !Option.contains(elsewhere, id);
  });

  if (Array.isReadonlyArrayEmpty(others)) {
    return <Detail>The next one stands at the top of the page.</Detail>;
  }

  return <EntryList entries={Array.map(others, entryFor)} isOrdered={isOrdered} />;
};
