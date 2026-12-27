import type { ReactElement } from 'react';

import { Lines } from '#src/shared/ui/lines.tsx';

import '#src/shared/ui/fact.css';

/**
 * Props of {@link Fact}: what stands on each of its lines.
 */
interface FactProps {
  readonly lines: readonly string[];
}

/**
 * One thing to know, in a list of them.
 */
export const Fact = ({ lines }: FactProps): ReactElement => {
  return (
    <li className="fact">
      <Lines lines={lines} />
    </li>
  );
};
