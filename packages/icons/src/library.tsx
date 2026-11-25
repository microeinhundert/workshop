import { OutlineIcon } from '#src/outline-icon.tsx';

/**
 * Four-tile grid icon of an image library.
 */
export const LibraryIcon = () => {
  return () => {
    return (
      <OutlineIcon>
        <rect height="6" rx="1.5" width="6" x="3.5" y="3.5" />
        <rect height="6" rx="1.5" width="6" x="14.5" y="3.5" />
        <rect height="6" rx="1.5" width="6" x="3.5" y="14.5" />
        <rect height="6" rx="1.5" width="6" x="14.5" y="14.5" />
      </OutlineIcon>
    );
  };
};
