import { Function } from 'effect';
import type { PropsWithChildren, ReactElement } from 'react';
import { Button } from 'react-aria-components/Button';
import { Disclosure, DisclosurePanel } from 'react-aria-components/Disclosure';

import '#src/shared/ui/folded.css';

/**
 * Props of {@link Folded}: what the press says, and what it shows.
 */
interface FoldedProps extends PropsWithChildren {
  /**
   * Puts the label into a heading, whose type it then takes; it stands alone without one.
   */
  readonly inHeading?: (label: ReactElement) => ReactElement;
  readonly label: string;
}

/**
 * What is shown at a press, and folded away at the next.
 */
export const Folded = ({ children, inHeading = Function.identity, label }: FoldedProps): ReactElement => {
  return (
    <Disclosure className="folded">
      {inHeading(
        <Button className="folded-label" slot="trigger">
          {label}
        </Button>,
      )}
      <DisclosurePanel className="folded-content">{children}</DisclosurePanel>
    </Disclosure>
  );
};
