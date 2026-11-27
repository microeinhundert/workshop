import { HtmlServer } from '@effect/ui/html';
import { classNames } from '@studio/ui/lib/class-names.ts';
import { SPRING_PROPERTIES } from '@studio/ui/lib/motion.ts';
import { Array, pipe, Record } from 'effect';
import { html } from 'remix/html-template';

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
 * The HTML document around a page Effect UI rendered on the server, ported from the Remix Studio document: its root
 * carries the design tokens, the spring timings and the element defaults beside the attributes the page's head set
 * (`lang`), its head the Studio's meta tags before the page's title, and its body the page in `#app`, the state the
 * client adopts and the hydrating module script. The stylesheet link, the state script and the module script carry
 * the request's CSP nonce; the rendered page and head are already escaped, every other value is escaped here.
 */
export const studioSsrDocument = (assets: StudioSsrDocumentAssets, page: HtmlServer.Rendered<unknown>) => {
  return html`<html ${html.raw`${page.htmlAttributes}`} class="${classNames(tokens.tokens, base.document)}" style="${SPRING_STYLE}">
    <head>
      <meta charset="utf-8" />
      <meta content="width=device-width,initial-scale=1,viewport-fit=cover" name="viewport" />
      <meta content="#09080a" name="theme-color" />
      <meta content="dark" name="color-scheme" />
      ${html.raw`${page.head}`}
      <link href="${assets.stylesheetHref}" nonce="${assets.nonce}" rel="stylesheet" />
    </head>
    <body ${html.raw`${page.bodyAttributes}`}>
      <div id="app">${html.raw`${page.html}`}</div>
      <script id="state" nonce="${assets.nonce}" type="application/json">
        ${html.raw`${HtmlServer.serializeState(page.state)}`}
      </script>
      <script nonce="${assets.nonce}" src="${assets.scriptHref}" type="module"></script>
    </body>
  </html>`;
};
