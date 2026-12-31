import type { ComponentType, ReactElement } from 'react';

import { Band } from '#src/shared/ui/band.tsx';

/**
 * Shows a section where it stands on the page.
 */
export const inBand = (Story: ComponentType): ReactElement => {
  return (
    <Band columns={1}>
      <Story />
    </Band>
  );
};
