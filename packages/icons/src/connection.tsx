import { OutlineIcon } from '#src/outline-icon.tsx';

/**
 * Slider icon of connection settings.
 */
export const ConnectionIcon = () => {
  return () => {
    return (
      <OutlineIcon>
        <path d="M3.5 7H6M12 7h8.5M3.5 17H12M18 17h2.5" />
        <circle cx="9" cy="7" r="3" />
        <circle cx="15" cy="17" r="3" />
      </OutlineIcon>
    );
  };
};
