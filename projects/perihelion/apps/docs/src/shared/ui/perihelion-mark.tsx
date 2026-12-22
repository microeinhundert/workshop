import type { DocsMarkProps } from '@microeinhundert/docs';
import { Array } from 'effect';
import type { ReactElement } from 'react';

import { MARK_PATHS, MARK_STROKE_WIDTH } from '#src/shared/model/brand.ts';

/**
 * The Perihelion mark in the current text colour: a beam and the pool of light it leaves.
 */
export const PerihelionMark = ({ className }: DocsMarkProps): ReactElement => {
  return (
    <svg aria-hidden="true" className={className} fill="none" focusable="false" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={MARK_STROKE_WIDTH} viewBox="0 0 24 24">
      {Array.map(MARK_PATHS, (path) => {
        return <path d={path} key={path} />;
      })}
    </svg>
  );
};
