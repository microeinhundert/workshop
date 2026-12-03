import type { DocsMarkProps } from '@microeinhundert/docs/shared/model/contribution.ts';
import { Array } from 'effect';
import type { ReactElement } from 'react';

import { MARK_PATHS, MARK_STROKE_WIDTH } from '#src/shared/model/brand.ts';

/**
 * The harness-kit mark in the current text colour: a hexagon, the kit, with a check leaving through its open side.
 */
export const HarnessKitMark = ({ className }: DocsMarkProps): ReactElement => {
  return (
    <svg aria-hidden="true" className={className} fill="none" focusable="false" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={MARK_STROKE_WIDTH} viewBox="0 0 24 24">
      {Array.map(MARK_PATHS, (path) => {
        return <path d={path} key={path} />;
      })}
    </svg>
  );
};
