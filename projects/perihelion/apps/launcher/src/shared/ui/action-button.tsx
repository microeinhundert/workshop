import type { ReactElement } from 'react';

/**
 * How much a button asks to be pressed: the main step of its screen, or another one.
 */
export type ActionLook = 'main' | 'other';

/**
 * Props of {@link ActionButton}: what it says, what it does, whether a command is under way, and its look.
 */
interface ActionButtonProps {
  readonly isBusy: boolean;
  readonly label: string;
  readonly look: ActionLook;
  readonly onPress: () => void;
}

/**
 * A button of a screen. While a command is under way it keeps its place and the focus, and takes no press.
 */
export const ActionButton = ({ isBusy, label, look, onPress }: ActionButtonProps): ReactElement => {
  return (
    <button
      aria-disabled={isBusy}
      className={`action action-${look}`}
      onClick={() => {
        if (!isBusy) {
          onPress();
        }
      }}
      type="button"
    >
      <span>{label}</span>
    </button>
  );
};
