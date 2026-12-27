import { Array } from 'effect';
import { Fragment, type ReactElement } from 'react';

import '#src/shared/ui/lines.css';

/**
 * Props of {@link Lines}: what stands on each line.
 */
interface LinesProps {
  readonly lines: readonly string[];
}

/**
 * Text that is broken where it is meant to be, at the end of a sentence or evenly, and read as one. A line that needs
 * more room than there is breaks once more by itself, balanced.
 */
export const Lines = ({ lines }: LinesProps): ReactElement => {
  return (
    <>
      {Array.map(lines, (line, index) => {
        return (
          <Fragment key={line}>
            {index > 0 && ' '}
            <span className="line">{line}</span>
          </Fragment>
        );
      })}
    </>
  );
};
