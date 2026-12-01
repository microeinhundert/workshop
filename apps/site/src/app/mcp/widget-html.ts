import { pipe, String } from 'effect';

import type { FrontendAssets } from '#src/app/http/frontend-assets.ts';

/**
 * The closing tags of the elements the widget's code is inlined in, in any case, which would end them early.
 */
const CLOSING_TAG = /<\/(script|style)/giu;

/**
 * The text with its closing `script` and `style` tags written so that the HTML parser does not take them for the end of
 * the element the text sits in; JavaScript and CSS read the escaped slash as the slash.
 */
const escapedForInlining = (code: string) => {
  return pipe(code, String.replaceAll(CLOSING_TAG, '<\u005C/$1'));
};

/**
 * The HTML document of the widget resource: the widget's stylesheet and module script inlined, since a widget has no
 * URL of its own to load them from, and the `#app` element the script mounts the widget in.
 */
export const widgetHtml = (widget: FrontendAssets['widget']) => {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8" /><meta content="width=device-width,initial-scale=1" name="viewport" /><meta content="dark" name="color-scheme" /><style>${escapedForInlining(widget.stylesheet)}</style></head><body><div id="app"></div><script type="module">${escapedForInlining(widget.script)}</script></body></html>`;
};
