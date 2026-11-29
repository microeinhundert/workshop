import { Array, Option, pipe, String } from 'effect';

/**
 * The label before the folder in `playwright install --dry-run ffmpeg`'s output.
 */
const INSTALL_LOCATION_LABEL = 'Install location:';

/**
 * The folder the pinned Playwright installs its ffmpeg build into and looks for it in, read from the output of
 * `playwright install --dry-run ffmpeg`; none when the output names no folder.
 */
export const ffmpegInstallLocation = (dryRunOutput: string) => {
  return Array.findFirst(String.split(dryRunOutput, '\n'), (line) => {
    return pipe(line, String.includes(INSTALL_LOCATION_LABEL));
  }).pipe(
    Option.flatMap((line) => {
      return Array.get(String.split(line, INSTALL_LOCATION_LABEL), 1);
    }),
    Option.map(String.trim),
  );
};

/**
 * What a person does when the ffmpeg build at `location` is missing: install it, or, in a cloud session whose network
 * policy blocks the download, link the build the container image ships.
 */
export const ffmpegMissingMessage = (location: string) => {
  return `The ffmpeg build the pinned Playwright records video with is missing at ${location}. Install it with \`npx playwright install ffmpeg\`; in a cloud session without network access, link the build the image ships: \`ln -s <the installed ffmpeg-<revision> folder> ${location}\`.`;
};
