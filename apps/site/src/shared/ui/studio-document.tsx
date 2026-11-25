import { SkipLink } from '@studio/ui/components/skip-link/skip-link.tsx';
import { classNames } from '@studio/ui/lib/class-names.ts';
import { SPRING_PROPERTIES } from '@studio/ui/lib/motion.ts';
import type { Handle, RemixNode } from 'remix/component';

import { type ActivePage, StudioDock } from '#src/shared/ui/studio-dock/studio-dock.tsx';

import base from '@studio/ui/styles/base.module.css';
import tokens from '@studio/ui/styles/tokens.module.css';

/**
 * Props of {@link StudioDocument}: the page's title and dock entry, the request's CSP nonce and the URLs of the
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
 * The HTML document around a server-rendered Studio page. Its root carries the design tokens, the spring timings
 * of the motion helpers and the element defaults; the page's content comes before the dock that floats above it; the stylesheet link and the module script carry the request's CSP nonce.
 */
export const StudioDocument = (handle: Handle<StudioDocumentProps>) => {
  return () => {
    const { props } = handle;

    return (
      <html class={classNames(tokens.tokens, base.document)} lang="en" style={SPRING_PROPERTIES}>
        <head>
          <meta charset="utf-8" />
          <meta content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover" name="viewport" />
          <meta content="#09080a" name="theme-color" />
          <meta content="dark" name="color-scheme" />
          <title>{props.title} · FLUX Person Compose Studio</title>
          <link href={props.stylesheetHref} nonce={props.nonce} rel="stylesheet" />
        </head>
        <body>
          <SkipLink />
          {props.children}
          <StudioDock active={props.active} />
          <script nonce={props.nonce} src={props.scriptHref} type="module" />
        </body>
      </html>
    );
  };
};
