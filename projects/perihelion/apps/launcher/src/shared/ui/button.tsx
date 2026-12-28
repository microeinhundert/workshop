import type { ReactElement, Ref } from 'react';
import { Button } from 'react-aria-components/Button';

import '#src/shared/ui/button.css';

/**
 * How a button looks, by how much it asks to be pressed.
 *
 * - `slab`: the one thing to do on a poster, as large as its title.
 * - `main`: the step most people take next on a page.
 * - `other`: a step beside it, or one of several that are equal.
 * - `quiet`: a way out, in underlined words.
 */
export type ButtonLook = 'main' | 'other' | 'quiet' | 'slab';

/**
 * How large a button is: as a screen needs it, or small enough for the header.
 */
export type ButtonSize = 'normal' | 'small';

/**
 * Props of {@link ButtonCommand}: what it says and does, how it looks, whether a command is under way, and what holds
 * the element.
 */
interface ButtonCommandProps {
  readonly buttonRef: Ref<HTMLButtonElement>;
  readonly isBusy: boolean;
  readonly label: string;
  readonly look: ButtonLook;
  readonly onPress: () => void;
  readonly size: ButtonSize;
}

/**
 * A button that starts a command. While that is under way it keeps its place and the focus, says that it takes no
 * press, and takes none.
 */
export const ButtonCommand = ({ buttonRef, isBusy, label, look, onPress, size }: ButtonCommandProps): ReactElement => {
  return (
    <Button
      // Not the library's `isPending`: it reads the name out again, from an image that stays at the top of the page for
      // seconds and has no name once the button is gone.
      aria-disabled={isBusy}
      className="button"
      data-look={look}
      data-size={size}
      onPress={() => {
        if (!isBusy) {
          onPress();
        }
      }}
      ref={buttonRef}
    >
      <span className="button-label">{label}</span>
    </Button>
  );
};
