import type { PropsWithChildren, ReactElement } from 'react';
import { Link } from 'react-aria-components/Link';

import '#src/shared/ui/text-link.css';

/**
 * Props of {@link TextLink}: where it leads.
 */
interface TextLinkProps extends PropsWithChildren {
  readonly url: string;
}

/**
 * A link inside of a text, in the colour of the words around it.
 */
export const TextLink = ({ children, url }: TextLinkProps): ReactElement => {
  return (
    <Link className="text-link" href={url}>
      {children}
    </Link>
  );
};
