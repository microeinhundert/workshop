import { OutlineIcon } from '#src/outline-icon.tsx';

/**
 * Right-pointing chevron icon of going to the next item.
 */
export const ChevronRightIcon = () => {
  return () => {
    return (
      <OutlineIcon>
        <path d="M9 5l7 7-7 7" />
      </OutlineIcon>
    );
  };
};
