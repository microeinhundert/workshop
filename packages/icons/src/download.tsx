import { OutlineIcon } from '#src/outline-icon.tsx';

/**
 * Arrow-into-tray icon of a download.
 */
export const DownloadIcon = () => {
  return () => {
    return (
      <OutlineIcon>
        <path d="M12 3.5v12.25M6.75 10.5 12 15.75l5.25-5.25M4.5 20.5h15" />
      </OutlineIcon>
    );
  };
};
