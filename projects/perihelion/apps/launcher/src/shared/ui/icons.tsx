import type { ReactElement, ReactNode } from 'react';

/**
 * Props of {@link Icon}: the shapes of the icon, drawn on a square of 20.
 */
interface IconProps {
  readonly children: ReactNode;
}

/**
 * An icon of the Launcher, filled in the colour of the words beside it, which say what it means.
 */
const Icon = ({ children }: IconProps): ReactElement => {
  return (
    <svg aria-hidden="true" className="size-5 shrink-0" fill="currentColor" viewBox="0 0 20 20">
      {children}
    </svg>
  );
};

/**
 * Play.
 */
export const PlayIcon = (): ReactElement => {
  return (
    <Icon>
      <path d="M6 4.3c0-1 1.1-1.6 1.9-1.1l8.6 5.7c.8.5.8 1.7 0 2.2l-8.6 5.7c-.8.5-1.9-.1-1.9-1.1z" />
    </Icon>
  );
};

/**
 * Pause.
 */
export const PauseIcon = (): ReactElement => {
  return (
    <Icon>
      <rect height="14" rx="1.25" width="4" x="4.5" y="3" />
      <rect height="14" rx="1.25" width="4" x="11.5" y="3" />
    </Icon>
  );
};
