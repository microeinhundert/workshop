import type { Handle, RemixNode } from 'remix/component';

import { SkipLink } from '#src/components/skip-link.tsx';
import { type ActivePage, StudioSidebar } from '#src/components/studio-sidebar.tsx';
import { classNames } from '#src/styles/class-names.ts';

import base from '#src/styles/base.module.css';
import tokens from '#src/styles/tokens.module.css';

/**
 * Props of {@link StudioDocument}: the page's title and sidebar entry, the request's CSP nonce and the URLs of the
 * deployed stylesheet and boot script.
 */
interface StudioDocumentProps {
  readonly active: ActivePage;
  readonly children?: RemixNode;
  readonly nonce: string;
  readonly scriptHref: string;
  readonly stylesheetHref: string;
  readonly title: string;
}

/**
 * The HTML document around a server-rendered Studio page. Its root carries the design tokens and the element
 * defaults; the stylesheet link and the module script carry the request's CSP nonce.
 */
export const StudioDocument = (handle: Handle<StudioDocumentProps>) => {
  return () => {
    const { props } = handle;

    return (
      <html class={classNames(tokens.tokens, base.document)} lang="en">
        <head>
          <meta charset="utf-8" />
          <meta content="width=device-width,initial-scale=1,viewport-fit=cover" name="viewport" />
          <title>{props.title} · FLUX Person Compose Studio</title>
          <link href={props.stylesheetHref} nonce={props.nonce} rel="stylesheet" />
        </head>
        <body>
          <SkipLink />
          <StudioSidebar active={props.active} />
          {props.children}
          <script nonce={props.nonce} src={props.scriptHref} type="module" />
        </body>
      </html>
    );
  };
};
