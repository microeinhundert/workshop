import { OutlineIcon, OutlineIconDot } from '#src/outline-icon.tsx';

/**
 * Letter-i-in-a-circle icon of more information.
 */
export const InfoIcon = () => {
  return () => {
    return (
      <OutlineIcon>
        <circle cx="12" cy="12" r="8.5" />
        <OutlineIconDot x={12} y={7.75} />
        <path d="M12 11.25v5" />
      </OutlineIcon>
    );
  };
};
