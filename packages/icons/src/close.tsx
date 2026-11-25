import { OutlineIcon } from '#src/outline-icon.tsx';

/**
 * Diagonal cross icon of closing or dismissing something.
 */
export const CloseIcon = () => {
  return () => {
    return (
      <OutlineIcon>
        <path d="M7 7l10 10M17 7L7 17" />
      </OutlineIcon>
    );
  };
};
