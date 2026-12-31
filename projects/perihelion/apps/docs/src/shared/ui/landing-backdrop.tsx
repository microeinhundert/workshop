import type { ReactElement } from 'react';

import { CAPTURES } from '#src/shared/model/captures.ts';

/**
 * The landing page's backdrop: the whole stage from the floor, 42 seconds into the Show, across the page's top.
 * The words stand in its crowd, which is darkened toward the foot so that they keep 4.5:1 (3:1 the headline), a
 * contrast no check of the built site measures. A window too low for the picture cuts its ceiling; on a narrow
 * screen it keeps to the top, above the words. The page hides it from assistive technology.
 */
export const LandingBackdrop = (): ReactElement => {
  return (
    <>
      <img
        alt=""
        className="landing-backdrop absolute inset-x-0 top-0 h-[25rem] w-full object-cover object-[50%_40%] lg:h-[calc(100%-3rem)] lg:object-[50%_75%]"
        decoding="async"
        fetchPriority="high"
        height={1440}
        src={CAPTURES['floor-wings'].source}
        width={2560}
      />
      <div className="absolute inset-x-0 top-0 h-[25rem] bg-linear-to-t from-fd-background from-4% via-fd-background/70 via-20% to-transparent to-40% lg:top-auto lg:bottom-0 lg:h-[28rem] lg:from-15% lg:via-fd-background/80 lg:via-50% lg:to-100%" />
    </>
  );
};
