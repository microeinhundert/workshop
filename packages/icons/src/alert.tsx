import { OutlineIcon, OutlineIconDot } from '#src/outline-icon.tsx';

/**
 * Exclamation-in-a-circle icon of something that went wrong.
 */
export const AlertIcon = () => {
  return () => {
    return (
      <OutlineIcon>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.75v5" />
        <OutlineIconDot x={12} y={16.25} />
      </OutlineIcon>
    );
  };
};
