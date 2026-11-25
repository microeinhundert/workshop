import { OutlineIcon } from '#src/outline-icon.tsx';

/**
 * Slider icon of connection settings.
 */
export const ConnectionIcon = () => {
  return () => {
    return (
      <OutlineIcon>
        <path d="M3.5 7h6.5m4 0h6.5M3.5 17h11m4 0h2" />
        <circle cx="12" cy="7" r="2.5" />
        <circle cx="16" cy="17" r="2.5" />
      </OutlineIcon>
    );
  };
};
