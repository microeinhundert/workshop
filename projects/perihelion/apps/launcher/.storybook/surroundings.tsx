import { Function } from 'effect';
import type { ReactElement, ReactNode } from 'react';

import { WindowFrame } from '#src/shared/ui/window-frame.tsx';

import '#.storybook/surroundings.css';

/**
 * Props of what surrounds a part in its stories: the part.
 */
interface SurroundingsProps {
  readonly children: ReactNode;
}

/**
 * How a part is shown whose place is the window's: on a docs page in a frame as high as the smallest one.
 */
export const WINDOW_PARAMETERS = {
  docs: {
    story: {
      height: '37.5rem',
    },
  },
};

/**
 * The smallest window the Launcher can have.
 */
export const SMALLEST_WINDOW = {
  globals: {
    viewport: {
      value: 'small',
    },
  },
};

/**
 * The window the Launcher opens with.
 */
export const OPENING_WINDOW = {
  globals: {
    viewport: {
      value: 'medium',
    },
  },
};

/**
 * The largest window the design is made for.
 */
export const LARGEST_WINDOW = {
  globals: {
    viewport: {
      value: 'large',
    },
  },
};

/**
 * The reader's own palette, which only the tests can show. A test in it is tagged `!dev`, or the Storybook shows it to
 * a reader as failed.
 */
export const FORCED_COLORS = {
  globals: {
    forcedColors: 'active',
  },
};

/**
 * Higher contrast, as the toolbar and the tests show it.
 */
export const HIGHER_CONTRAST = {
  globals: {
    contrast: 'more',
  },
};

/**
 * Reduced motion, as the toolbar and the tests show it.
 */
export const REDUCED_MOTION = {
  globals: {
    motion: 'reduce',
  },
};

/**
 * The bare ground with the window's margin, for a part that stands anywhere.
 */
export const Ground = ({ children }: SurroundingsProps): ReactElement => {
  return <main className="surroundings-ground">{children}</main>;
};

/**
 * The parts of a screen beside each other, each with its own room.
 */
export const Row = ({ children }: SurroundingsProps): ReactElement => {
  return <div className="surroundings-row">{children}</div>;
};

/**
 * The window without anything else in it, for a part whose place is the window's.
 */
export const EmptyWindow = ({ children }: SurroundingsProps): ReactElement => {
  return (
    <WindowFrame currency="current" entrance="words" header={null} leaving={null} name={null} onEscape={Function.constVoid} screenKey="story">
      {children}
    </WindowFrame>
  );
};
