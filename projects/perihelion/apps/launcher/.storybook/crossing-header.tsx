import { type ReactElement, type ReactNode, useState } from 'react';

import { ButtonCommand, type ButtonLook } from '#src/shared/ui/button.tsx';
import { Header } from '#src/shared/ui/header.tsx';

/**
 * Props of {@link CrossingHeader}: what holds on every screen.
 */
interface CrossingHeaderProps {
  readonly notice: ReactNode;
}

/**
 * Props of {@link Crossing}: what it says, how it looks, and where it leads.
 */
interface CrossingProps {
  readonly label: string;
  readonly look: ButtonLook;
  readonly onPress: () => void;
}

/**
 * A button of the header that leads to the other side.
 */
const Crossing = ({ label, look, onPress }: CrossingProps): ReactElement => {
  return <ButtonCommand buttonRef={null} isBusy={false} label={label} look={look} onPress={onPress} size="small" />;
};

/**
 * The header as a person goes to the page about reports and back: the line that opens the page is only there while the
 * page is not.
 */
export const CrossingHeader = ({ notice }: CrossingHeaderProps): ReactElement => {
  const [isPageShown, setIsPageShown] = useState(false);

  /**
   * Opens the page.
   */
  const open = () => {
    setIsPageShown(true);
  };

  /**
   * Closes the page.
   */
  const close = () => {
    setIsPageShown(false);
  };

  return <Header link={!isPageShown && <Crossing label="Reports are off" look="quiet" onPress={open} />} notice={notice} status={null} step={isPageShown && <Crossing label="Close" look="other" onPress={close} />} />;
};
