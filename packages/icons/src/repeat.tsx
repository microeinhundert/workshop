import { OutlineIcon } from '#src/outline-icon.tsx';

/**
 * Circling-arrows icon of a repeat.
 */
export const RepeatIcon = () => {
  return () => {
    return (
      <OutlineIcon>
        <path d="M19.5 12a7.5 7.5 0 0 1-13 5.1M4.5 12a7.5 7.5 0 0 1 13-5.1" />
        <path d="M17.5 3.5v3.4h-3.4M6.5 20.5v-3.4h3.4" />
      </OutlineIcon>
    );
  };
};
