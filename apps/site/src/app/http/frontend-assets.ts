import { Context } from 'effect';

/**
 * The built browser bundle: the content-hashed shared chunks and stylesheet by file name, the script that hydrates the
 * pages Effect UI renders, the stylesheet's file name and the deployed version that versioned script URLs must name.
 */
export interface FrontendAssets {
  readonly files: {
    readonly [key: string]: string;
  };
  readonly hydrate: string;
  readonly stylesheet: string;
  readonly version: string;
}

/**
 * The browser bundle this deployment serves, which the asset routes answer from and every page's document links to.
 */
export class BrowserAssets extends Context.Service<BrowserAssets, FrontendAssets>()('@studio/site/app/http/frontend-assets/BrowserAssets') {}
