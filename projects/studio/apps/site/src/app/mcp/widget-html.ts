import { pipe, String } from 'effect';

import type { FrontendAssets } from '#src/app/http/frontend-assets.ts';
import { STUDIO_ORIGIN_META } from '#src/shared/model/studio-origin.ts';

/**
 * The closing tags of the elements the widget's code is inlined in, in any case, which would end them early.
 */
const CLOSING_TAG = /<\/(script|style)/giu;

/**
 * What the HTML spec's restrictions for the contents of script elements forbid in a script, in any case: `<!--` and
 * `<script` open the double escaped state, in which the closing tag no longer ends the element.
 */
const DOUBLE_ESCAPE_OPENER = /<(!--|script)/giu;

/**
 * The text with its closing `script` and `style` tags written so that the HTML parser does not take them for the end of
 * the element the text sits in; JavaScript and CSS read the escaped slash as the slash.
 */
const escapedForInlining = (code: string) => {
  return pipe(code, String.replaceAll(CLOSING_TAG, '<\u005C/$1'));
};

/**
 * The widget's script escaped for its element: the closing tags as in {@link escapedForInlining}, and the `<!--` and
 * `<script` that open the double escaped state with the hexadecimal escape of their `<`, which JavaScript reads as the
 * character inside a string, template or regular expression, the only places the bundle holds them.
 */
const escapedScript = (script: string) => {
  return pipe(escapedForInlining(script), String.replaceAll(DOUBLE_ESCAPE_OPENER, '\u005Cx3C$1'));
};

/**
 * The text of an attribute value with the characters that would end the value or open a tag written as references.
 */
const escapedAttribute = (value: string) => {
  return pipe(value, String.replaceAll('&', '&amp;'), String.replaceAll('"', '&quot;'), String.replaceAll('<', '&lt;'), String.replaceAll('>', '&gt;'));
};

/**
 * The HTML document of the widget resource: the widget's stylesheet and module script inlined, since a widget has no
 * URL of its own to load them from, the `studio-origin` meta element that pins the origin the widget opens links on,
 * and the `#app` element the script mounts the widget in.
 */
export const widgetHtml = (widget: FrontendAssets['widget'], origin: string) => {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8" /><meta content="${escapedAttribute(origin)}" name="${STUDIO_ORIGIN_META}" /><meta content="width=device-width,initial-scale=1" name="viewport" /><meta content="light dark" name="color-scheme" /><style>${escapedForInlining(widget.stylesheet)}</style></head><body><div id="app"></div><script type="module">${escapedScript(widget.script)}</script></body></html>`;
};
