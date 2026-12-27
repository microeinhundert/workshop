import type { ReactElement } from 'react';

import '#src/shared/ui/rule.css';

/**
 * The line between what a page is about and what it says of that.
 */
export const Rule = (): ReactElement => {
  return <hr className="rule" />;
};
