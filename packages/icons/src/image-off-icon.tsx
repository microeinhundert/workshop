/**
 * Crossed-out picture icon of an image that could not be loaded.
 */
export const ImageOffIcon = () => {
  return () => {
    return (
      <svg aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" viewBox="0 0 24 24">
        <path d="M8.5 4.5h9a3 3 0 0 1 3 3v9" />
        <path d="M19.6 19.1a3 3 0 0 1-2.1.9h-11a3 3 0 0 1-3-3v-10a3 3 0 0 1 .9-2.1" />
        <path d="m3.5 16 4.5-4.5 4 4" />
        <path d="M15.5 9.5h.01" stroke-width="2.2" />
        <path d="M3 3 21 21" />
      </svg>
    );
  };
};
