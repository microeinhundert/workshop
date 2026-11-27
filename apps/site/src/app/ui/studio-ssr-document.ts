import { HtmlServer } from '@effect/ui/html';
import { classNames } from '@studio/ui/lib/class-names.ts';
import { SPRING_PROPERTIES } from '@studio/ui/lib/motion.ts';
import { Array, pipe, Record, String } from 'effect';

import base from '@studio/ui/styles/base.module.css';
import tokens from '@studio/ui/styles/tokens.module.css';

/**
 * What the document around an Effect UI page links: the request's CSP nonce and the URLs of the deployed stylesheet
 * and of the module script that hydrates the page.
 */
export interface StudioSsrDocumentAssets {
  readonly nonce: string;
  readonly scriptHref: string;
  readonly stylesheetHref: string;
}

/**
 * The spring timings of the motion helpers as the inline style of the document root.
 */
const SPRING_STYLE = pipe(
  Record.toEntries(SPRING_PROPERTIES),
  Array.map(([name, value]) => {
    return `${name}:${value}`;
  }),
  Array.join(';'),
);

/**
 * The value escaped for a double-quoted attribute.
 */
const attribute = (value: string) => {
  return pipe(value, String.replaceAll('&', '&amp;'), String.replaceAll('"', '&quot;'), String.replaceAll('<', '&lt;'), String.replaceAll('>', '&gt;'));
};

/**
 * The Studio document's template, ported from the Remix Studio document: its root carries the design tokens, the
 * spring timings and the element defaults, its head the Studio's meta tags and the stylesheet, and its body the page's
 * `#app` and the hydrating module script. The stylesheet link and the module script carry the request's CSP nonce.
 */
const template = (assets: StudioSsrDocumentAssets) => {
  return `<!DOCTYPE html><html class="${attribute(classNames(tokens.tokens, base.document))}" style="${attribute(SPRING_STYLE)}"><head><meta charset="utf-8" /><meta content="width=device-width,initial-scale=1,viewport-fit=cover" name="viewport" /><meta content="#09080a" name="theme-color" /><meta content="dark" name="color-scheme" /><link href="${attribute(assets.stylesheetHref)}" nonce="${attribute(assets.nonce)}" rel="stylesheet" /></head><body><div id="app"><!--app-html--></div><script nonce="${attribute(assets.nonce)}" src="${attribute(assets.scriptHref)}" type="module"></script></body></html>`;
};

/**
 * The HTML document around a page Effect UI rendered on the server: the Studio template filled by Effect UI, which adds
 * the attributes the page's head set (`lang`) to the root and body, the page's head before the end of the Studio's,
 * the page in `#app` and, before the end of the body, the state the client adopts as a JSON data block. A data block
 * is never run, so the page's CSP needs no nonce on it. The rendered page and head are already escaped, every value of
 * the template is escaped here.
 */
export const studioSsrDocument = (assets: StudioSsrDocumentAssets, page: HtmlServer.Rendered<unknown>) => {
  return HtmlServer.document(template(assets), page);
};
