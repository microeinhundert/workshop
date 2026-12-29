import { Array, Function, Option, Record, String } from 'effect';

/**
 * The name of a screenshot: the side it shows and what is on it, as `before-landing-phone.png`.
 */
const SCREENSHOT = /^(?<side>before|after)-(?<subject>[\da-z]+(?:-[\da-z]+)*)\.png$/v;

/**
 * A screenshot in its folder: its file name, its side of the change and what is on it.
 */
interface Screenshot {
  readonly file: string;
  readonly side: string;
  readonly subject: string;
}

/**
 * The two sides of what a pair of screenshots shows, each by its file or, for a page, as a
 * picture in Base64. A side is none where the screen is new or gone.
 */
export interface ScreenshotPair {
  readonly after: Option.Option<string>;
  readonly before: Option.Option<string>;
  readonly subject: string;
}

/**
 * A file as a screenshot, none where its name does not say what it shows.
 */
const asScreenshot = (file: string) => {
  return Option.map(String.match(file, SCREENSHOT), ({ groups }): Screenshot => {
    return {
      file,
      side: groups?.side ?? '',
      subject: groups?.subject ?? '',
    };
  });
};

/**
 * The names among the files of a folder that name no screenshot.
 */
export const misnamedFiles = (files: readonly string[]) => {
  return Array.filter(files, (file) => {
    return Option.isNone(asScreenshot(file));
  });
};

/**
 * The files of a folder as pairs, one for each subject.
 */
export const screenshotPairs = (files: readonly string[]): readonly ScreenshotPair[] => {
  const screenshots = Array.getSomes(Array.map(files, asScreenshot));

  const bySubject = Array.groupBy(screenshots, ({ subject }) => {
    return subject;
  });

  return Array.map(Record.toEntries(bySubject), ([subject, sides]) => {
    /**
     * The file of one side, none where the folder has none.
     */
    const fileOf = (wanted: string) => {
      const screenshot = Array.findFirst(sides, ({ side }) => {
        return side === wanted;
      });

      return Option.map(screenshot, ({ file }) => {
        return file;
      });
    };

    return {
      after: fileOf('after'),
      before: fileOf('before'),
      subject,
    };
  });
};

/**
 * One side of a page: its title over the picture, or over the word that there is none.
 */
const figure = (title: string, picture: Option.Option<string>) => {
  const content = Option.match(picture, {
    onNone: Function.constant('<p>No screenshot</p>'),
    onSome: (base64) => {
      return `<img alt="${title}" src="data:image/webp;base64,${base64}">`;
    },
  });

  return `<figure><figcaption>${title}</figcaption>${content}</figure>`;
};

/**
 * The page of a pair: the picture before beside the one after, each within its
 * half. It holds the pictures itself, since GitHub loads nothing else for it.
 */
export const pairPage = ({ after, before, subject }: ScreenshotPair) => {
  const style = 'body{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin:24px;font:600 16px/1.5 system-ui,sans-serif;color:#1f2328;background:#fff}figure{margin:0}img{max-width:100%;border:1px solid #d1d9e0}';

  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${subject}</title><style>${style}</style>${figure('Before', before)}${figure('After', after)}</html>`;
};
