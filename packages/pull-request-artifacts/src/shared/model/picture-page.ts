import { Array, Function, Option, pipe, String } from 'effect';

/**
 * A picture with the words over it; it is Base64 of a WebP, none where the page says that there is no picture.
 */
interface PictureFigure {
  readonly caption: string;
  readonly picture: Option.Option<string>;
}

/**
 * A part of a page: a heading, over pictures that stand side by side.
 */
export interface PictureSection {
  readonly figures: readonly PictureFigure[];
  readonly heading: string;
}

/**
 * The look of a page, which GitHub shows in a frame of its own.
 */
const STYLE =
  'body{margin:24px;font:16px/1.5 system-ui,sans-serif;color:#1f2328;background:#fff}section{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:24px}figure{margin:0}figcaption{margin-bottom:8px;font-weight:600}img{max-width:100%;border:1px solid #d1d9e0}';

/**
 * A text of the page, with what HTML would read as its own written as references.
 */
const escaped = (text: string) => {
  return pipe(text, String.replaceAll('&', '&amp;'), String.replaceAll('<', '&lt;'), String.replaceAll('>', '&gt;'), String.replaceAll('"', '&quot;'));
};

/**
 * A picture under its caption, or the words that there is none.
 */
const figureMarkup = ({ caption, picture }: PictureFigure) => {
  const title = escaped(caption);

  const content = Option.match(picture, {
    onNone: Function.constant('<p>No picture</p>'),
    onSome: (base64) => {
      return `<img alt="${title}" src="data:image/webp;base64,${base64}">`;
    },
  });

  return `<figure><figcaption>${title}</figcaption>${content}</figure>`;
};

/**
 * A page of pictures. It holds the pictures itself, since GitHub loads nothing else for it.
 */
export const picturePage = (title: string, sections: readonly PictureSection[]) => {
  const parts = Array.map(sections, ({ figures, heading }) => {
    return `<h2>${escaped(heading)}</h2><section>${Array.join(Array.map(figures, figureMarkup), '')}</section>`;
  });

  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${escaped(title)}</title><style>${STYLE}</style>${Array.join(parts, '')}</html>`;
};
