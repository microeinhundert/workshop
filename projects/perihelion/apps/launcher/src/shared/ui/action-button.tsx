import type { ReactElement, ReactNode } from 'react';

/**
 * Props of {@link ActionButton}: what it says, what it does, whether it is the main step of its screen, and whether
 * what it began is still under way.
 */
interface ActionButtonProps {
  readonly children: ReactNode;
  readonly isBusy: boolean;
  readonly isMain: boolean;
  readonly onPress: () => void;
}

/**
 * A button of a screen. While what it began is under way it keeps its place and the focus, and takes no second press.
 */
export const ActionButton = ({ children, isBusy, isMain, onPress }: ActionButtonProps): ReactElement => {
  return (
    <button
      aria-disabled={isBusy}
      className={`action ${isMain ? 'action-main' : 'action-other'}`}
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
