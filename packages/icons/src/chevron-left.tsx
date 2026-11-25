import { OutlineIcon } from '#src/outline-icon.tsx';

/**
 * Left-pointing chevron icon of going back or to the previous item.
 */
export const ChevronLeftIcon = () => {
  return () => {
    return (
      <OutlineIcon>
        <path d="M15 5l-7 7 7 7" />
      </OutlineIcon>
    );
  };
};
