import { Folded } from '@microeinhundert/flow-map/parts';
import type { PropsWithChildren, ReactElement, ReactNode } from 'react';

import '#src/shared/ui/entry.css';
import '#src/shared/ui/folded-entry.css';

/**
 * Props of {@link FoldedEntry}: what it is called, and what a press on the name shows.
 */
interface FoldedEntryProps extends PropsWithChildren {
  /**
   * What stands before its name.
   */
  readonly mark: ReactNode;
  readonly name: string;
  readonly state: 'done' | 'open';
}

/**
 * The name as the heading of the entry.
 */
const asName = (label: ReactElement) => {
  return <h4 className="entry-name">{label}</h4>;
};

/**
 * Something in a list that says its name alone, until it is opened.
 */
export const FoldedEntry = ({ children, mark, name, state }: FoldedEntryProps): ReactElement => {
  return (
    <li className="entry folded-entry" data-state={state}>
      {mark}
      <div className="entry-content">
        <Folded inHeading={asName} label={name}>
          <div className="folded-entry-content">{children}</div>
        </Folded>
      </div>
    </li>
  );
};
