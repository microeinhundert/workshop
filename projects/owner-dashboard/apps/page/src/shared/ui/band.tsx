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
  /**
   * Whether it lies on a ground of its own, as what is no list.
   */
  readonly isTinted: boolean;
}

/**
 * A strip across the page, with room over and under what stands in it.
 */
export const Band = ({ children, columns, isTinted }: BandProps): ReactElement => {
  return (
    <div className="band" data-tinted={isTinted}>
      <div className="band-content" data-columns={columns}>
        {children}
      </div>
    </div>
  );
};
