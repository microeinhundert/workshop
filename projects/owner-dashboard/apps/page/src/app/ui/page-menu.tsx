import { Array } from 'effect';
import type { ReactElement } from 'react';
import { Link } from 'react-aria-components/Link';

import type { Anchor } from '#src/shared/model/anchor.ts';

import '#src/app/ui/page-menu.css';

/**
 * A part of the page as the menu names it.
 */
export interface MenuPart {
  /**
   * The name a link leads to.
   */
  readonly anchor: Anchor;
  /**
   * How much waits for the owner there.
   */
  readonly count: number;
  readonly name: string;
}

/**
 * Props of {@link PageMenu}.
 */
interface PageMenuProps {
  readonly parts: readonly MenuPart[];
}

/**
 * Leads to the parts of the page, and stays in sight.
 */
export const PageMenu = ({ parts }: PageMenuProps): ReactElement => {
  return (
    <nav aria-label="Parts of the dashboard" className="page-menu">
      <div className="page-menu-content">
        {Array.map(parts, ({ anchor, count, name }) => {
          return (
            <Link className="page-menu-link" href={`#${anchor}`} key={anchor}>
              {name}
              {count > 0 && <span className="page-menu-count">{count}</span>}
            </Link>
          );
        })}
      </div>
    </nav>
  );
};
