import { OutlineIcon } from '#src/outline-icon.tsx';

/**
 * Waste-bin icon of a deletion.
 */
export const TrashIcon = () => {
  return () => {
    return (
      <OutlineIcon>
        <path d="M4.5 7h15M10 3.5h4M6.5 7l.9 12.2a1.5 1.5 0 0 0 1.5 1.3h6.2a1.5 1.5 0 0 0 1.5-1.3L17.5 7" />
      </OutlineIcon>
    );
  };
};
