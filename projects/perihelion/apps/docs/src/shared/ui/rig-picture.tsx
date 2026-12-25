import { Array } from 'effect';
import type { ReactElement } from 'react';

import { RIG_PLACES } from '#src/shared/model/rig-places.ts';
import { Picture } from '#src/shared/ui/capture.tsx';

/**
 * The stage from the floor with the parts of the Rig numbered, as the table below it on the page explains them. The
 * numbers are for the eye: the table says the same without them.
 */
export const RigPicture = (): ReactElement => {
  return (
    <figure className="not-prose relative my-6 overflow-hidden rounded-xl ring-1 ring-fd-border">
      <Picture name="floor-rise" />
      <div aria-hidden="true" className="absolute inset-0">
        {Array.map(RIG_PLACES, ({ across, down }, index) => {
          return (
            <span
              className="absolute flex size-4.5 -translate-1/2 items-center justify-center rounded-full bg-white text-[0.6875rem] leading-none font-semibold text-black tabular-nums shadow-[0_0_0_3px_rgb(0_0_0/0.55)] sm:size-6 sm:text-xs"
              key={index}
              style={{
                left: `${across}%`,
                top: `${down}%`,
              }}
            >
              {index + 1}
            </span>
          );
        })}
      </div>
    </figure>
  );
};
