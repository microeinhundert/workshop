import type { ReactElement } from 'react';

import { CAPTURES } from '#src/shared/model/captures.ts';

/**
 * The landing page's backdrop: the stage from the floor under two sheets of laser light, across the whole opening,
 * darker toward the words in front of it. On a narrow screen the picture keeps to the top, above the words. The page
 * hides it from assistive technology.
 */
export const OpeningPicture = (): ReactElement => {
  return (
    <div className="absolute inset-x-0 top-0 h-[25rem] lg:left-auto lg:h-full lg:w-[78vw]">
      <img alt="" className="opening-picture size-full object-cover object-[50%_35%]" decoding="async" fetchPriority="high" height={1440} src={CAPTURES['floor-sheets'].source} width={2560} />
      <div className="absolute inset-0 bg-linear-to-t from-fd-background via-fd-background/40 via-25% to-transparent to-60%" />
      <div className="absolute inset-0 hidden bg-linear-to-r from-fd-background from-2% via-fd-background/55 via-28% to-transparent to-60% lg:block" />
    </div>
  );
};
