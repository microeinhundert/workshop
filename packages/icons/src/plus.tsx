import { OutlineIcon } from '#src/outline-icon.tsx';

/**
 * Upright-cross icon of adding something.
 */
export const PlusIcon = () => {
  return () => {
    return (
      <OutlineIcon>
        <path d="M12 5.5v13M5.5 12h13" />
      </OutlineIcon>
    );
  };
};
