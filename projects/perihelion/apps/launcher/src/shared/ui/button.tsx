import type { ReactElement, Ref } from 'react';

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
 * Props of {@link Button}: what it says and does, how it looks, whether a command is under way, and what holds the
 * element.
 */
interface ButtonProps {
  readonly buttonRef: Ref<HTMLButtonElement>;
  readonly isBusy: boolean;
  readonly label: string;
  readonly look: ButtonLook;
  readonly onPress: () => void;
  readonly size: ButtonSize;
}

/**
 * A button. While a command is under way it keeps its place and the focus, and takes no press. A key that is held down
 * is one press, so that it does not go on to press what the focus moves to.
 */
export const Button = ({ buttonRef, isBusy, label, look, onPress, size }: ButtonProps): ReactElement => {
  return (
    <button
      aria-disabled={isBusy}
      className="button"
      data-look={look}
      data-size={size}
      onClick={() => {
        if (!isBusy) {
          onPress();
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.repeat) {
          event.preventDefault();
        }
      }}
      ref={buttonRef}
      type="button"
    >
      <span className="button-label">{label}</span>
    </button>
  );
};
