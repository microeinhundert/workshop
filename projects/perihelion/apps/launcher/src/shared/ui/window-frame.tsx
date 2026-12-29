import type { ReactElement, ReactNode } from 'react';
import { useKeyboard } from 'react-aria/useKeyboard';

import '#src/shared/ui/window-frame.css';

/**
 * What the screen of a window follows: `travel` where the name goes
 * to its other place first, and `words` where only the words change.
 */
export type ScreenEntrance = 'travel' | 'words';

/**
 * Whether what the screen says is still so, or may be out of date.
 */
export type ScreenCurrency = 'current' | 'outdated';

/**
 * Props of {@link WindowFrame}: the parts of the window, what its screen
 * follows as it comes, whether what it says is still so, and what Escape does.
 */
interface WindowFrameProps {
  /**
   * The screen: a poster or a page.
   */
  readonly children: ReactNode;
  readonly currency: ScreenCurrency;
  readonly entrance: ScreenEntrance;
  readonly header: ReactNode;
  /**
   * The screen that stood there before, which fades out, none at the start.
   */
  readonly leaving: ReactNode;
  readonly name: ReactNode;
  /**
   * What the escape key does, left out where nothing is open to close.
   */
  readonly onEscape?: () => void;
  /**
   * What the screen is called, so that one that takes the place of another comes anew.
   */
  readonly screenKey: string;
}

/**
 * The window: its header, the name, and the screen. A screen that ends goes first, then the name travels where it has
 * to, and the next screen comes. Nothing of the one that goes can be pressed or read out any more.
 */
export const WindowFrame = ({ children, currency, entrance, header, leaving, name, onEscape, screenKey }: WindowFrameProps): ReactElement => {
  const {
    keyboardProps: { onKeyDown },
  } = useKeyboard({
    shortcuts: {
      Escape: () => {
        onEscape?.();
      },
    },
  });

  return (
    <main className="window" onKeyDown={onKeyDown}>
      {header}
      {name}
      <div aria-hidden="true" className="window-leaving" inert key={`before-${screenKey}`}>
        {leaving}
      </div>
      <div className="window-screen" data-currency={currency} data-entrance={entrance} key={screenKey}>
        {children}
      </div>
    </main>
  );
};
