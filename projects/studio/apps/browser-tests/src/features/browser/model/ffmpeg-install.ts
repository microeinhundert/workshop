import { Array, Function, Number, Option, pipe, String } from 'effect';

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
 * The folder of an ffmpeg build in Playwright's browsers folder, with its revision.
 */
const FFMPEG_FOLDER = /^ffmpeg-(\d+)$/u;

/**
 * An entry of the real browsers folder and the name the synthesized folder gives it.
 */
interface BrowserLink {
  readonly name: string;
  readonly target: string;
}

/**
 * The revision an ffmpeg build folder names; none for any other entry.
 */
const ffmpegRevision = (entry: string) => {
  return pipe(
    entry,
    String.match(FFMPEG_FOLDER),
    Option.flatMap((match) => {
      return Number.parse(match[1] ?? String.empty);
    }),
  );
};

/**
 * The newest ffmpeg build among the entries of a browsers folder; none where none is shipped.
 */
const newestFfmpeg = (entries: readonly string[]) => {
  return pipe(
    entries,
    Array.flatMap((entry) => {
      return pipe(
        ffmpegRevision(entry),
        Option.map((revision) => {
          return {
            entry,
            revision,
          };
        }),
        Option.toArray,
      );
    }),
    Array.sortWith((build) => {
      return build.revision;
    }, Number.Order),
    Array.last,
    Option.map((build) => {
      return build.entry;
    }),
  );
};

/**
 * Whether an entry of the browsers folder is an ffmpeg build folder (`ffmpeg-<revision>`), whatever it holds.
 */
export const isFfmpegFolder = (entry: string) => {
  return Option.isSome(ffmpegRevision(entry));
};

/**
 * What the synthesized browsers folder holds, given the entries of the real one, the name of the ffmpeg build the
 * pinned Playwright wants (`ffmpeg-1013`) and the `usable` ffmpeg builds among the entries, the ones that hold an
 * executable: every entry under its own name, and, where the wanted build is not usable (missing, or a folder that
 * holds no executable), the newest usable `ffmpeg-<revision>` under the wanted name instead. No usable ffmpeg build
 * adds nothing.
 */
export const browserLinks = (entries: readonly string[], wanted: string, usable: readonly string[]): readonly BrowserLink[] => {
  const alias = Option.filter(newestFfmpeg(usable), Function.constant(!Array.contains(usable, wanted)));

  const own = Array.flatMap(entries, (entry): readonly BrowserLink[] => {
    if (entry === wanted && Option.isSome(alias)) {
      return [];
    }

    return [
      {
        name: entry,
        target: entry,
      },
    ];
  });

  return Option.match(alias, {
    onNone: Function.constant(own),
    onSome: (entry) => {
      return [
        ...own,
        {
          name: wanted,
          target: entry,
        },
      ];
    },
  });
};

/**
 * What a person does when the ffmpeg build at `location` is missing, or holds none of the `executables`, and the
 * browsers folder ships no other revision with one to use under that name: install it.
 */
export const ffmpegMissingMessage = (location: string, executables: readonly string[], browsers: string) => {
  return `The ffmpeg build the pinned Playwright records video with is missing at ${location}: it holds none of ${Array.join(executables, ', ')}, and ${browsers} ships no other revision with one. Install it with \`npx playwright install ffmpeg\`.`;
};
