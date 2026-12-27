import type { ReactElement, ReactNode } from 'react';

/**
 * How much a button asks to be pressed: the main step of its screen, another step, the way out, or what plays and
 * pauses the Show, which is an icon alone.
 */
export type ActionLook = 'main' | 'other' | 'out' | 'play';

/**
 * Props of {@link ActionButton}: what it says, what it does, whether what it began is still under way, and its look.
 */
interface ActionButtonProps {
  readonly children: ReactNode;
  readonly isBusy: boolean;
  /**
   * What a screen reader says, where the button shows an icon alone.
   */
  readonly label?: string;
  readonly look: ActionLook;
  readonly onPress: () => void;
}

/**
 * A button of a screen. While what it began is under way it keeps its place and the focus, and takes no second press.
 */
export const ActionButton = ({ children, isBusy, label, look, onPress }: ActionButtonProps): ReactElement => {
  return (
    <button
      aria-disabled={isBusy}
      aria-label={label}
      className={`action action-${look}`}
      onClick={() => {
        if (!isBusy) {
          onPress();
        }
      }}
      type="button"
    >
      {children}
    </button>
  );
};
