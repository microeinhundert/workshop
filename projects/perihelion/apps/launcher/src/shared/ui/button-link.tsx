import type { ReactElement } from 'react';
import { Link } from 'react-aria-components/Link';

import '#src/shared/ui/button.css';

/**
 * Props of {@link ButtonLink}: what it says, and the address it leads to.
 */
interface ButtonLinkProps {
  readonly href: string;
  readonly label: string;
}

/**
 * The main button of a page that has no program behind it any more, which loads another one.
 */
export const ButtonLink = ({ href, label }: ButtonLinkProps): ReactElement => {
  return (
    <Link className="button" data-look="main" data-size="normal" href={href}>
      <span className="button-label">{label}</span>
    </Link>
  );
};
