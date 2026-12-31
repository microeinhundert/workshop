import type { ComponentType, ReactElement } from 'react';

import { Band } from '#src/shared/ui/band.tsx';

/**
 * Shows a section where it stands on the page.
 */
export const inBand = (Story: ComponentType): ReactElement => {
  return (
    <Band columns={1} isTinted={false}>
      <Story />
    </Band>
  );
};

/**
 * Shows a part of the map on the ground of the map.
 */
export const inTintedBand = (Story: ComponentType): ReactElement => {
  return (
    <Band columns={1} isTinted>
      <Story />
    </Band>
  );
};
