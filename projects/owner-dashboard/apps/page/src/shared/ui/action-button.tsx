import type { PropsWithChildren, ReactElement } from 'react';
import { Button } from 'react-aria-components/Button';

import '#src/shared/ui/action-button.css';

/**
 * Props of {@link ActionButton}: its label, and what a press does.
 */
interface ActionButtonProps extends PropsWithChildren {
  /**
   * What a screen reader calls it. It begins with the label and says what the press is about.
   */
  readonly name: string;
  readonly onPress: () => void;
}

/**
 * A button that takes the press of a finger on more than it shows.
 */
export const ActionButton = ({ children, name, onPress }: ActionButtonProps): ReactElement => {
  return (
    <Button aria-label={name} className="action-button" onPress={onPress}>
      {children}
    </Button>
  );
};
