import { OutlineIcon } from '#src/outline-icon.tsx';

/**
 * Circling-arrows icon of a repeat.
 */
export const RepeatIcon = () => {
  return () => {
    return (
      <OutlineIcon>
        <path d="M3.5 12a8.5 8.5 0 0 1 14.51-6.01L20.5 8.5" />
        <path d="M20.5 4v4.5H16" />
        <path d="M20.5 12a8.5 8.5 0 0 1-14.51 6.01L3.5 15.5" />
        <path d="M3.5 20v-4.5H8" />
      </OutlineIcon>
    );
  };
};
