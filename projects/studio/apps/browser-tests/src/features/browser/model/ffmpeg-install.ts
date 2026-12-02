import { Array, Option, pipe, String } from 'effect';

/**
 * The label before the folder in `playwright install --dry-run ffmpeg`'s output.
 */
const INSTALL_LOCATION_LABEL = 'Install location:';

/**
 * The label before the archive's URL in `playwright install --dry-run ffmpeg`'s output.
 */
const DOWNLOAD_URL_LABEL = 'Download url:';

/**
 * The extension of the archive the ffmpeg build is downloaded as.
 */
const ARCHIVE_EXTENSION = '.zip';

/**
 * What follows the label on the line of the dry run's output that holds it, trimmed; none when no line holds it.
 */
const labelledValue = (dryRunOutput: string, label: string) => {
  return Array.findFirst(String.split(dryRunOutput, '\n'), (line) => {
    return pipe(line, String.includes(label));
  }).pipe(
    Option.flatMap((line) => {
      return Array.get(String.split(line, label), 1);
    }),
    Option.map(String.trim),
  );
};

/**
 * The folder the pinned Playwright installs its ffmpeg build into and looks for it in, read from the output of
 * `playwright install --dry-run ffmpeg`; none when the output names no folder.
 */
export const ffmpegInstallLocation = (dryRunOutput: string) => {
  return labelledValue(dryRunOutput, INSTALL_LOCATION_LABEL);
};

/**
 * The names the ffmpeg executable may have inside the install folder, read from the archive in the dry run's download
 * URL (`…/ffmpeg-linux.zip` unpacks to `ffmpeg-linux`, and an executable on Windows ends in `.exe`); none when the
 * output names no download.
 */
export const ffmpegExecutableNames = (dryRunOutput: string) => {
  return labelledValue(dryRunOutput, DOWNLOAD_URL_LABEL).pipe(
    Option.map((url) => {
      return Array.lastNonEmpty(String.split(url, '/'));
    }),
    Option.map(String.replace(ARCHIVE_EXTENSION, '')),
    Option.map((name) => {
      return [name, `${name}.exe`];
    }),
  );
};

/**
 * What a person does when the ffmpeg build at `location` is missing, or holds none of the `executables`: install it, or,
 * in a cloud session whose network policy blocks the download, link the build the container image ships.
 */
export const ffmpegMissingMessage = (location: string, executables: readonly string[]) => {
  return `The ffmpeg build the pinned Playwright records video with is missing at ${location}: it holds none of ${Array.join(executables, ', ')}. Install it with \`npx playwright install ffmpeg\`; in a cloud session without network access, link the build the image ships: \`ln -s <the installed ffmpeg-<revision> folder> ${location}\`.`;
};
