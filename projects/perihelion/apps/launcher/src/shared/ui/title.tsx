import type { ReactElement, ReactNode, Ref } from 'react';

import '#src/shared/ui/title.css';

/**
 * The colour a title speaks in: that of every other one, or the one that only a warning has.
 */
export type TitleTone = 'plain' | 'warning';

/**
 * Props of {@link Title}: what it says, what of the screen a screen reader reads with it, and what holds the element.
 */
interface TitleProps {
  readonly children: ReactNode;
  /**
   * The identifier of the words that explain it.
   */
  readonly describedBy: string;
  readonly titleRef: Ref<HTMLHeadingElement>;
  readonly tone: TitleTone;
}

/**
 * The title of a screen, in the largest step of type. It takes the focus so that a screen reader reads the screen, not
 * to be worked, so it shows no frame then.
 */
export const Title = ({ children, describedBy, titleRef, tone }: TitleProps): ReactElement => {
  return (
    <h1 aria-describedby={describedBy} className="title" data-tone={tone} ref={titleRef} tabIndex={-1}>
      {children}
    </h1>
  );
};
