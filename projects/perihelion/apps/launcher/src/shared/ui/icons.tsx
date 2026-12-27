import type { ReactElement, ReactNode } from 'react';

/**
 * Props of {@link Icon}: the shapes of the icon, drawn on a square of 20.
 */
interface IconProps {
  readonly children: ReactNode;
}

/**
 * An icon of the Launcher, filled in the colour of what it stands on or beside, whose words say what it means.
 */
const Icon = ({ children }: IconProps): ReactElement => {
  return (
    <svg aria-hidden="true" className="icon" fill="currentColor" viewBox="0 0 20 20">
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

/**
 * A warning, which waits for the person's decision: a triangle, as on the road.
 */
export const WarningIcon = (): ReactElement => {
  return (
    <Icon>
      <path clipRule="evenodd" d="M8.27 2.5a2 2 0 0 1 3.46 0l7 12.1A2 2 0 0 1 17 17.6H3a2 2 0 0 1-1.73-3zM10 6.4a1 1 0 0 0-1 1.06l.2 3.6a.8.8 0 0 0 1.6 0l.2-3.6A1 1 0 0 0 10 6.4zm0 6.9a1.05 1.05 0 1 0 0 2.1 1.05 1.05 0 0 0 0-2.1z" fillRule="evenodd" />
    </Icon>
  );
};

/**
 * Trouble, which stopped what was going on: a round, as no warning is.
 */
export const TroubleIcon = (): ReactElement => {
  return (
    <Icon>
      <path clipRule="evenodd" d="M10 1.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM10 5.2a1 1 0 0 0-1 1.06l.24 4.3a.76.76 0 0 0 1.52 0l.24-4.3A1 1 0 0 0 10 5.2zm0 7.4a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2z" fillRule="evenodd" />
    </Icon>
  );
};
