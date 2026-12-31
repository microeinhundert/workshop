import type { PropsWithChildren, ReactElement } from 'react';

import '#src/shared/ui/detail.css';

/**
 * A sentence that explains what stands over it.
 */
export const Detail = ({ children }: PropsWithChildren): ReactElement => {
  return <p className="detail">{children}</p>;
};
