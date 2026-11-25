import { OutlineIcon } from '#src/outline-icon.tsx';

/**
 * Stacked-folder icon of groups.
 */
export const GroupsIcon = () => {
  return () => {
    return (
      <OutlineIcon>
        <rect height="11.5" rx="3" width="17" x="3.5" y="9" />
        <path d="M6.5 6.25h11M9.5 3.5h5" />
      </OutlineIcon>
    );
  };
};
