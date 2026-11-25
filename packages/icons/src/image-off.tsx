import { OutlineIcon, OutlineIconDot } from '#src/outline-icon.tsx';

/**
 * Crossed-out picture icon of an image that could not be loaded.
 */
export const ImageOffIcon = () => {
  return () => {
    return (
      <OutlineIcon>
        <path d="M8 3.5h9.5a3 3 0 0 1 3 3V16" />
        <path d="M16 20.5H6.5a3 3 0 0 1-3-3V8" />
        <path d="M3.5 16.5 7.5 12.5l3 2.5" />
        <OutlineIconDot x={15.5} y={8.5} />
        <path d="M3.5 3.5 20.5 20.5" />
      </OutlineIcon>
    );
  };
};
