import type { ReactElement } from 'react';

import { Lines } from '#src/shared/ui/lines.tsx';

import '#src/shared/ui/lead.css';

/**
 * How a lead speaks: `plain` is read first, `quiet` goes on from there, and `amount` is a figure that counts.
 */
type LeadTone = 'amount' | 'plain' | 'quiet';

/**
 * Props of {@link Lead}: what stands on each of its lines, and how it speaks.
 */
interface LeadProps {
  readonly lines: readonly string[];
  readonly tone: LeadTone;
}

/**
 * The one thing to read by whoever reads no more: a sentence or two beside the title of a page, or below the name on a
 * poster.
 */
export const Lead = ({ lines, tone }: LeadProps): ReactElement => {
  return (
    <p className="lead" data-tone={tone}>
      <Lines lines={lines} />
    </p>
  );
};
