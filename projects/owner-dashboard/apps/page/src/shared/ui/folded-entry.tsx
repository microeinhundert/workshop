import type { PropsWithChildren, ReactElement, ReactNode } from 'react';
import { Button } from 'react-aria-components/Button';
import { Disclosure, DisclosurePanel } from 'react-aria-components/Disclosure';

import '#src/shared/ui/entry.css';
import '@microeinhundert/flow-map/folded.css';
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
 * Something in a list that says its name alone, until it is opened.
 */
export const FoldedEntry = ({ children, mark, name, state }: FoldedEntryProps): ReactElement => {
  return (
    <li className="entry folded-entry" data-state={state}>
      {mark}
      <Disclosure className="entry-content">
        <h4 className="entry-name">
          <Button className="folded-label folded-entry-label" slot="trigger">
            {name}
          </Button>
        </h4>
        <DisclosurePanel>
          <div className="folded-entry-content">{children}</div>
        </DisclosurePanel>
      </Disclosure>
    </li>
  );
};
