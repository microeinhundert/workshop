import type { PropsWithChildren, ReactElement } from 'react';
import { Link } from 'react-aria-components/Link';

import '#src/shared/ui/action-button.css';

/**
 * Props of {@link ActionLink}: its label, and where it leads.
 */
interface ActionLinkProps extends PropsWithChildren {
  readonly href: string;
  /**
   * What a screen reader calls it. It begins with the label and says what stands behind the link.
   */
  readonly name: string;
}

/**
 * A link that is the next thing to do with what stands beside it, and so looks like a button.
 */
export const ActionLink = ({ children, href, name }: ActionLinkProps): ReactElement => {
  return (
    <Link aria-label={name} className="action-button" href={href}>
      {children}
    </Link>
  );
};
