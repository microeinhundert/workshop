import type { ReactElement } from 'react';

import '#src/shared/ui/figure.css';

/**
 * Props of {@link Figure}: how far something is, as a part from 0 to 1 and as it is written, and whether a screen
 * reader passes over it, since something beside it says the same.
 */
interface FigureProps {
  readonly isDecorative: boolean;
  readonly part: number;
  readonly text: string;
}

/**
 * A number that counts, in the colour the light in the name has at its part, and in the type of what it stands in.
 */
export const Figure = ({ isDecorative, part, text }: FigureProps): ReactElement => {
  return (
    <span aria-hidden={isDecorative} className="figure" data-part={part}>
      {text}
    </span>
  );
};
