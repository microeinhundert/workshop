import type { PropsWithChildren, ReactElement } from 'react';

import '#src/shared/ui/band.css';

/**
 * Props of {@link Band}: what stands in it.
 */
interface BandProps extends PropsWithChildren {
  /**
   * How many parts stand side by side where the window is wide enough.
   */
  readonly columns: 1 | 2;
}

/**
 * A strip across the page, with room over and under what stands in it.
 */
export const Band = ({ children, columns }: BandProps): ReactElement => {
  return (
    <div className="band">
      <div className="band-content" data-columns={columns}>
        {children}
      </div>
    </div>
  );
};
