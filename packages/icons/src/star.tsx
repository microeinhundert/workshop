import { OutlineIcon } from '#src/outline-icon.tsx';

/**
 * Five-pointed star icon of favorites, outlined; a stylesheet fills it to mark a favorite.
 */
export const StarIcon = () => {
  return () => {
    return (
      <OutlineIcon>
        <path d="m12 3.5 2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.85 6.75 19.6l1-5.8L3.5 9.7l5.9-.9Z" />
      </OutlineIcon>
    );
  };
};
