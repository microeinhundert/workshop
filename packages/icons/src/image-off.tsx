import { OutlineIcon, OutlineIconDot } from '#src/outline-icon.tsx';

/**
 * Crossed-out picture icon of an image that could not be loaded.
 */
export const ImageOffIcon = () => {
  return () => {
    return (
      <OutlineIcon>
        <path d="M8.5 4.5h9a3 3 0 0 1 3 3v9" />
        <path d="M19.6 19.1a3 3 0 0 1-2.1.9h-11a3 3 0 0 1-3-3v-10a3 3 0 0 1 .9-2.1" />
        <path d="m3.5 16 4.5-4.5 4 4" />
        <OutlineIconDot x={15.5} y={9.5} />
        <path d="M3.5 3.5 20.5 20.5" />
      </OutlineIcon>
    );
  };
};
